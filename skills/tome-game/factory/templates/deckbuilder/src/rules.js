// The rules: a night of card fights. A state and an input in, the next state out; no clock,
// no dice of its own (the seed is in the state), no screen. So a script plays a thousand
// nights in a second, and the page plays the same clicks again under other numbers.
import { makePiles, drawCards, playFromHand, discardHand } from "../engine/deck.js";
import { rowBoxes } from "../engine/layout.js";
import { random } from "../engine/rng.js";

/** What can be tuned, each with the range of its slider. */
export const tweaks = {
  hp: { value: 40, min: 10, max: 80, step: 1, note: "what you start the night with" },
  energy: { value: 3, min: 1, max: 6, step: 1, note: "energy a turn" },
  hand: { value: 5, min: 2, max: 8, step: 1, note: "cards drawn a turn" },
  rest: { value: 6, min: 0, max: 20, step: 1, note: "healed after a fight won" },
  "foe.hp": { value: 1, min: 0.5, max: 2, step: 0.05, unit: "×", note: "every enemy's hp, times this" },
  "foe.hit": { value: 1, min: 0.5, max: 2, step: 0.05, unit: "×", note: "every enemy's hit, times this" },
  tired: { value: 0.25, min: 0, max: 0.6, step: 0.05, note: "the share of a hit that being tired takes away" },
};

// Where things are on the 640 × 360 picture: a click meets these boxes, and the picture draws there.
export const CARD = [100, 132];
export const HAND = [20, 222, 600];
export const END = [548, 190, 84, 24];
export const FOE = [112, 148];
export const FOES = [190, 30, 440];
export const YOU = [14, 52, 156, 112];
export const OFFER = [110, 96, 420];
export const SKIP = [282, 246, 76, 24];
export const AGAIN = [270, 212, 100, 24];

/** What does not change while playing: the cards, the enemies, and this scene's fights. */
export function load(files, scene) {
  const cards = JSON.parse(files["data/cards.json"]);
  const foes = JSON.parse(files["data/enemies.json"]);
  const fights = (scene.fights ?? [Object.keys(foes)[0]]).map((f) => (Array.isArray(f) ? f : [f]));
  for (const id of fights.flat()) if (!foes[id]) throw new Error(`scene ${scene.name}: no enemy ${id} in data/enemies.json`);
  const names = fights.map((f) => f.join("+"));
  return {
    cards,
    foes,
    fights,
    stages: names.map((n, i) => (names.indexOf(n) === names.lastIndexOf(n) ? n : `${i + 1}:${n}`)),
    starters: Object.entries(cards).flatMap(([id, c]) => Array(c.start ?? 0).fill(id)),
    pool: { common: Object.keys(cards).filter((id) => cards[id].pool === "common"), rare: Object.keys(cards).filter((id) => cards[id].pool === "rare") },
  };
}

/** The numbers a hit is worked out with, kept in the state so the picture can say what a card or an enemy will do now. */
const tuneOf = (T) => ({ tired: T.tired, hit: T["foe.hit"] });

/** A new night: the starting deck, full health, the first fight begun. */
export function init(world, T, seed) {
  const s = { seed, t: 0, tune: tuneOf(T), mode: "fight", floor: 0, hp: T.hp, max: T.hp, block: 0, heat: 0, tired: 0, energy: 0, turn: 0, turns: 0, cards: {}, next: 1, piles: null, powers: [], used: {}, foes: [], picked: null, offer: [], taken: [], stages: [], fx: [], down: [] };
  for (const id of world.starters) s.cards[s.next++] = id;
  startFight(s, world, T);
  return s;
}

function startFight(s, world, T) {
  s.mode = "fight";
  s.piles = makePiles(Object.keys(s.cards).map(Number), s);
  Object.assign(s, { block: 0, heat: 0, tired: 0, powers: [], turn: 0, picked: null });
  s.foes = world.fights[s.floor].map((id) => {
    const hp = Math.max(1, Math.round(world.foes[id].hp * T["foe.hp"]));
    return { id, hp, max: hp, block: 0, tired: 0, rage: 0, at: 0 };
  });
  startTurn(s, T);
}

function startTurn(s, T) {
  s.energy = T.energy;
  s.block = 0;
  s.used = {};
  s.turn++;
  s.turns++;
  drawCards(s.piles, T.hand, s);
}

/** What an enemy will do on its turn: one step of its plan ({attack, times} | {block} | {tire} | {rage}). */
export const intentOf = (world, f) => world.foes[f.id].plan[f.at % world.foes[f.id].plan.length];
/** One hit of an enemy's attack as it would land now. */
export const foeHit = (world, s, f) => Math.max(0, Math.round(((intentOf(world, f).attack ?? 0) + f.rage) * s.tune.hit * (f.tired > 0 ? 1 - s.tune.tired : 1)));
/** One hit of a card as it would land now (heat adds, being tired takes away). */
export const hitOf = (s, card) => Math.max(0, Math.round(((card.deal ?? 0) + s.heat) * (s.tired > 0 ? 1 - s.tune.tired : 1)));
/** The living enemies: [{f, i}]. */
export const living = (s) => s.foes.map((f, i) => ({ f, i })).filter((x) => x.f.hp > 0);
/** Whether a card is aimed at one enemy. */
export const aimed = (card) => Boolean(card.deal || card.tire);

/** What a card does, in words made from its numbers: the lines on its face. deal: one hit as it would land now. */
export function describe(card, deal = card.deal) {
  const out = [];
  if (card.type === "power") out.push(`On ${card.each}: ${[card.heat ? `Heat +${card.heat}` : "", card.block ? `Block ${card.block}` : ""].filter(Boolean).join(", ")}${card.limit ? ` (${card.limit} a turn)` : ""}.`);
  else {
    if (card.deal) out.push(`Deal ${deal}${(card.times ?? 1) > 1 ? ` x${card.times}` : ""}.`);
    if (card.block) out.push(`Block ${card.block}.`);
    if (card.heat) out.push(`Heat +${card.heat}.`);
    if (card.tire) out.push(`Tire ${card.tire}.`);
    if (card.energy) out.push(`Energy +${card.energy}.`);
    if (card.draw) out.push(`Draw ${card.draw}.`);
  }
  if (card.exhaust) out.push("Once.");
  return out.join(" ");
}

const fx = (s, on, what, n) => s.fx.push({ at: s.t, on, what, n });

function hurtFoe(s, i, n) {
  const f = s.foes[i];
  const took = Math.max(0, n - f.block);
  f.block = Math.max(0, f.block - n);
  f.hp = Math.max(0, f.hp - took);
  fx(s, `foe:${i}`, took ? "hit" : "blocked", took);
}

function play(s, world, T, uid, target, events) {
  const id = s.cards[uid];
  const card = world.cards[id];
  if (!card || !s.piles.hand.includes(uid) || card.cost > s.energy) return;
  s.energy -= card.cost;
  playFromHand(s.piles, uid, card.type === "power" || card.exhaust ? "gone" : "discard");
  s.picked = null;
  events.push({ what: "play", id, ...(target !== null ? { on: s.foes[target].id } : {}) });
  if (card.type === "power") s.powers.push(id);
  else {
    if (card.deal) for (let n = 0; n < (card.times ?? 1) && s.foes[target].hp > 0; n++) hurtFoe(s, target, hitOf(s, card));
    if (card.block) s.block += card.block;
    if (card.heat) s.heat += card.heat;
    if (card.tire && s.foes[target].hp > 0) s.foes[target].tired += card.tire;
    if (card.energy) s.energy += card.energy;
    if (card.draw) drawCards(s.piles, card.draw, s);
  }
  // The powers in play answer the card just played.
  for (const pid of s.powers) {
    const p = world.cards[pid];
    if (pid === id && card.type === "power") continue;
    if (p.each !== card.type || (s.used[pid] ?? 0) >= (p.limit ?? Infinity)) continue;
    s.used[pid] = (s.used[pid] ?? 0) + 1;
    if (p.heat) s.heat += p.heat;
    if (p.block) s.block += p.block;
  }
  if (living(s).length === 0) wonFight(s, world, T, events);
}

function wonFight(s, world, T, events) {
  s.stages.push({ name: world.stages[s.floor], passed: true, hp: s.hp, turns: s.turn });
  events.push({ what: "won", id: world.stages[s.floor] });
  s.hp = Math.min(s.max, s.hp + T.rest);
  discardHand(s.piles);
  s.floor++;
  if (s.floor >= world.fights.length) return void (s.mode = "won");
  s.mode = "reward";
  s.offer = [];
  while (s.offer.length < 3) {
    const from = world.pool[random(s) < 0.25 && world.pool.rare.length ? "rare" : "common"].filter((id) => !s.offer.includes(id));
    if (from.length === 0 && s.offer.length >= world.pool.common.length + world.pool.rare.length) break;
    if (from.length) s.offer.push(from[Math.floor(random(s) * from.length)]);
  }
}

function endTurn(s, world, T, events) {
  discardHand(s.piles);
  s.picked = null;
  if (s.tired > 0) s.tired--;
  for (const { f, i } of living(s)) {
    const it = intentOf(world, f);
    f.block = 0;
    if (it.attack)
      for (let n = 0; n < (it.times ?? 1) && s.hp > 0; n++) {
        const hit = foeHit(world, s, f);
        const took = Math.max(0, hit - s.block);
        s.block = Math.max(0, s.block - hit);
        s.hp = Math.max(0, s.hp - took);
        fx(s, "you", took ? "hit" : "blocked", took);
      }
    if (it.block) f.block += it.block;
    if (it.tire) s.tired += it.tire;
    if (it.rage) f.rage += it.rage;
    if (f.tired > 0) f.tired--;
    f.at++;
    events.push({ what: "foe", id: f.id, does: Object.keys(it)[0] });
    if (s.hp <= 0) break;
  }
  if (s.hp <= 0) {
    s.mode = "lost";
    s.stages.push({ name: world.stages[s.floor], passed: false });
    events.push({ what: "lost", by: world.stages[s.floor] });
  } else startTurn(s, T);
}

/** What a click on a thing (or its key) does. */
function act(s, world, T, tap, events) {
  const [kind, arg] = tap.split(":");
  if (s.mode === "fight") {
    if (kind === "end") return endTurn(s, world, T, events);
    if (kind === "card") {
      const uid = Number(arg);
      const card = world.cards[s.cards[uid]];
      if (!card || !s.piles.hand.includes(uid)) return;
      if (card.cost > s.energy) return void fx(s, tap, "no", 0);
      const alive = living(s);
      if (!aimed(card)) return play(s, world, T, uid, null, events);
      if (alive.length === 1) return play(s, world, T, uid, alive[0].i, events);
      s.picked = s.picked === uid ? null : uid;
    } else if (kind === "foe" && s.picked !== null) {
      const i = Number(arg);
      if (s.foes[i]?.hp > 0) play(s, world, T, s.picked, i, events);
    }
  } else if (s.mode === "reward") {
    if (kind === "reward" && s.offer[Number(arg)]) {
      const id = s.offer[Number(arg)];
      s.cards[s.next++] = id;
      s.taken.push(id);
      events.push({ what: "take", id });
      startFight(s, world, T);
    } else if (kind === "skip") startFight(s, world, T);
  } else if (kind === "again") {
    const fresh = init(world, T, s.seed);
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, fresh);
  }
}

/** One tick. input: {tap: the id of the thing clicked} for the tick of a click, and the keys held. Returns what happened. */
export function step(s, input, world, T) {
  const events = [];
  s.t++;
  s.tune = tuneOf(T);
  s.fx = s.fx.filter((x) => s.t - x.at < 50);
  const held = Object.keys(input).filter((k) => input[k] === true);
  // A key counts once, on the tick it goes down.
  const pressed = held.filter((k) => !s.down.includes(k));
  s.down = held;
  let tap = typeof input.tap === "string" ? input.tap : null;
  for (const k of tap ? [] : pressed) {
    const n = Number(k.replace(/^card/, "")) - 1;
    if (k === "end") tap = s.mode === "reward" ? "skip" : s.mode === "fight" ? "end" : "again";
    else if (s.mode === "fight" && s.piles.hand[n] !== undefined) tap = `card:${s.piles.hand[n]}`;
    else if (s.mode === "reward" && s.offer[n]) tap = `reward:${n}`;
  }
  if (tap) act(s, world, T, tap, events);
  return events;
}

/** The boxes of the enemies of this fight (an enemy keeps its place when another falls). */
export const foeBoxes = (s) => rowBoxes(s.foes.length, FOE, FOES, 24);
/** The boxes of the hand's cards, in the hand's order; later cards lie over earlier ones. */
export const handBoxes = (s) => rowBoxes(s.piles.hand.length, CARD, HAND);
export const offerBoxes = (s) => rowBoxes(s.offer.length, CARD, OFFER, 28);

/** What is in the game now, each with its box, in the order drawn: what a click meets and a comment points at. */
export function things(s, world) {
  const out = [{ id: "you", kind: "player", box: YOU, state: { hp: s.hp, block: s.block, heat: s.heat, tired: s.tired, energy: s.energy } }];
  if (s.mode === "fight") {
    const fb = foeBoxes(s);
    s.foes.forEach((f, i) => f.hp > 0 && out.push({ id: `foe:${i}`, kind: "foe", box: fb[i], tap: s.picked !== null, from: `data/enemies.json#${f.id}`, state: { hp: f.hp, block: f.block, next: intentOf(world, f) } }));
    const hb = handBoxes(s);
    s.piles.hand.forEach((uid, i) => out.push({ id: `card:${uid}`, kind: "card", box: hb[i], tap: true, from: `data/cards.json#${s.cards[uid]}`, state: { cost: world.cards[s.cards[uid]].cost, energy: s.energy } }));
    out.push({ id: "end", kind: "button", box: END, tap: true });
  } else if (s.mode === "reward") {
    const ob = offerBoxes(s);
    s.offer.forEach((id, i) => out.push({ id: `reward:${i}`, kind: "card", box: ob[i], tap: true, from: `data/cards.json#${id}` }));
    out.push({ id: "skip", kind: "button", box: SKIP, tap: true });
  } else out.push({ id: "again", kind: "button", box: AGAIN, tap: true });
  return out;
}

/** How it stands: over or not, won or not, the fights it got through and the cards it took. */
export function status(s, world) {
  return {
    over: s.mode === "won" || s.mode === "lost",
    won: s.mode === "won",
    why: s.mode === "won" ? "cleared" : s.mode === "lost" ? `lost to ${world.stages[s.floor]}` : null,
    score: { hp: s.hp, turns: s.turns, deck: Object.keys(s.cards).length },
    stages: s.stages,
    with: s.taken,
  };
}

/** What the numbers mean in the game's own terms: shown beside the sliders. */
export function derive(T, world) {
  const starters = world.starters.map((id) => world.cards[id]);
  const per = (key) => {
    const list = starters.filter((c) => c[key] && c.cost > 0);
    return list.length ? list.reduce((n, c) => n + (c[key] * (c.times ?? 1)) / c.cost, 0) / list.length : 0;
  };
  const hits = Object.values(world.foes).flatMap((f) => f.plan.map((p) => (p.attack ?? 0) * (p.times ?? 1)));
  return [
    { name: "starting deck: damage for 1 energy", value: per("deal") },
    { name: "starting deck: block for 1 energy", value: per("block") },
    { name: "the hardest turn an enemy has", value: Math.round(Math.max(0, ...hits) * T["foe.hit"]), unit: "damage" },
    { name: "a turn's energy as damage", value: per("deal") * T.energy, note: "what a hand of plain attacks does" },
  ];
}
