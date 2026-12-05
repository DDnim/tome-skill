// The picture: one frame of pixels from a state. It changes nothing in the state and reads
// no clock, so a script draws the same frame the page shows. A card's face is drawn from
// its row of data by one function, used for the hand, the reward, and the table of cards.
import { rect, disc, rgba } from "../engine/pixels.js";
import { readPalette, readSheet } from "../engine/sprite.js";
import { text, textWidth, readFont, write, widthOf } from "../engine/text.js";
import { panel, bar, blitBig } from "../engine/ui.js";
import { CARD, END, FOE, YOU, SKIP, AGAIN, describe, intentOf, foeHit, hitOf, handBoxes, foeBoxes, offerBoxes } from "./rules.js";

const C = Object.fromEntries(
  Object.entries({
    ink: "#1a1622", cream: "#f6efe0", shade: "#d6c9ac", steel: "#a9b0c0", slate: "#40465e", night: "#262b40", deep: "#171a2a",
    red: "#d8504a", darkred: "#8f2f3c", orange: "#f09a3e", yellow: "#ffd75e", green: "#5faf5a", blue: "#5f8fe0", deepblue: "#3b4f9c",
    violet: "#9a6fd0", deepviolet: "#5c3f94", wood: "#a8734a", deepwood: "#6b452f", plank: "#5a3a28",
  }).map(([k, v]) => [k, rgba(v)]),
);
const SKY = ["#10121f", "#131628", "#171a30", "#1b1f38", "#1f2440", "#232947"].map(rgba);
const ROOF = rgba("#161a2c");
const STREET = rgba("#1c2036");
const VEIL = [16, 18, 31, 190];
const TYPE = { attack: [C.red, C.darkred], skill: [C.blue, C.deepblue], power: [C.violet, C.deepviolet] };

/** The art, read once. */
export function prepare(files, game) {
  const pal = readPalette(files[game.palette]);
  const sheet = (name) => readSheet(files[`art/${name}.sprite`], pal);
  return { pal, font: readFont(files[game.font]), icons: sheet("icons"), marks: sheet("marks"), foes: sheet("foes") };
}

/** Text with a dark edge under it, to be read on any ground. */
function label(frame, font, s, x, y, c, opts) {
  write(frame, font, s, x + 1, y + 1, C.ink, opts);
  return write(frame, font, s, x, y, c, opts);
}

/** A card as the hand shows it, its corner at x, y. o.lit: a bright edge; o.dim: it can not be played now; o.deal: one hit as it would land now. */
export function cardFace(frame, art, card, x, y, o = {}) {
  const [w, h] = CARD;
  const [main, dark] = TYPE[card.type] ?? TYPE.skill;
  panel(frame, x, y, w, h, C.cream, o.lit ? C.yellow : C.ink);
  if (o.lit) panel(frame, x + 1, y + 1, w - 2, h - 2, C.cream, C.yellow);
  rect(frame, x + 2, y + 2, w - 4, 18, main);
  rect(frame, x + 2, y + 19, w - 4, 1, dark);
  disc(frame, x + 11, y + 11, 8, C.ink);
  disc(frame, x + 11, y + 11, 7, C.yellow);
  write(frame, art.font, String(card.cost), x + 7, y + 3, C.ink);
  text(frame, card.type, x + w - 5 - textWidth(card.type), y + 8, C.cream);
  rect(frame, x + 4, y + 22, w - 8, 36, C.night);
  blitBig(frame, art.icons.frames[card.art], x + w / 2 - 16, y + 24, 2);
  write(frame, art.font, card.name, x + 4, y + 60, C.ink, { width: w - 8, align: "center", lines: 1 });
  rect(frame, x + 8, y + 77, w - 16, 1, C.shade);
  write(frame, art.font, describe(card, o.deal ?? card.deal), x + 5, y + 80, o.deal !== undefined && o.deal !== card.deal ? (o.deal > card.deal ? C.darkred : C.deepviolet) : C.slate, { width: w - 10, align: "center", lines: 3 });
  if (o.dim) rect(frame, x + 1, y + 1, w - 2, h - 2, [23, 26, 42, 110]);
}

/** What an enemy will do, as a mark and a number, centred on cx. */
function intent(frame, art, it, hit, cx, y, small = false) {
  const [mark, words, c] = it.attack !== undefined ? ["attack", `${hit}${(it.times ?? 1) > 1 ? `x${it.times}` : ""}`, C.yellow] : it.block ? ["block", `${it.block}`, C.blue] : it.tire ? ["tired", `${it.tire}`, C.violet] : ["rage", `+${it.rage}`, C.red];
  if (small) {
    blitBig(frame, art.marks.frames[mark], cx, y, 1);
    return 10 + text(frame, words, cx + 10, y + 2, c) + 6;
  }
  const wd = 18 + widthOf(art.font, words);
  blitBig(frame, art.marks.frames[mark], Math.round(cx - wd / 2), y, 2);
  label(frame, art.font, words, Math.round(cx - wd / 2) + 18, y, c);
  return wd;
}

/** An enemy, its box's corner at x, y. st: {hp, max, block, tired, rage, intent, hit} as it stands, or {plan} for its row of data. */
function drawFoe(frame, art, def, x, y, st) {
  const [w] = FOE;
  if (st.intent) intent(frame, art, st.intent, st.hit, x + w / 2, y + 2);
  blitBig(frame, art.foes.frames[def.art], x + w / 2 - 32, y + 20, 2);
  bar(frame, x + 8, y + 90, w - 16, 8, st.hp / st.max, C.red, C.deep);
  const hp = `${st.hp}/${st.max}`;
  text(frame, hp, Math.round(x + w / 2 - textWidth(hp) / 2), y + 92, C.cream);
  label(frame, art.font, def.name, x, y + 101, C.cream, { width: w, align: "center", lines: 1 });
  let sx = x + 8;
  if (st.plan) for (const it of st.plan) sx += intent(frame, art, it, it.attack, sx, y + 121, true);
  else
    for (const [mark, n] of [["block", st.block], ["tired", st.tired], ["rage", st.rage]])
      if (n > 0) {
        blitBig(frame, art.marks.frames[mark], sx, y + 121, 1);
        sx += 10 + text(frame, String(n), sx + 10, y + 123, C.cream) + 6;
      }
}

/**
 * The rows of data that have a face: the page shows a file of these as pictures, and a
 * script draws them into one PNG. {size: [w, h], draw(frame, row, art, key)}.
 */
export const faces = {
  "data/cards.json": { size: CARD, draw: (frame, row, art) => cardFace(frame, art, row, 0, 0) },
  "data/enemies.json": {
    size: [FOE[0], 136],
    draw(frame, row, art) {
      rect(frame, 0, 0, frame.w, frame.h, STREET);
      drawFoe(frame, art, row, 0, 2, { hp: row.hp, max: row.hp, plan: row.plan });
    },
  },
};

/** The night market behind everything, drawn by code. */
function scene(frame, t) {
  const W = frame.w;
  SKY.forEach((c, i) => rect(frame, 0, i * 20, W, 20, c));
  for (let i = 0; i < 9; i++) {
    const x = i * 76 - 10;
    const top = 56 + ((i * 37) % 30);
    rect(frame, x, top, 64, 118 - top, ROOF);
    for (let j = 0; j < 3; j++) if ((i + j) % 3 !== 0) rect(frame, x + 8 + j * 18, top + 8, 6, 8, (i * 7 + j) % 4 === 0 ? C.slate : C.deepwood);
  }
  rect(frame, 0, 116, W, 68, STREET);
  rect(frame, 0, 116, W, 1, C.slate);
  for (let x = 0; x < W; x++) rect(frame, x, Math.round(24 + 5 * Math.sin(x / 31)), 1, 1, C.slate);
  for (let i = 0; i < 11; i++) {
    const x = 14 + i * 61;
    const y = Math.round(27 + 5 * Math.sin(x / 31) + Math.sin(t / 34 + i * 1.7));
    rect(frame, x, y - 3, 1, 3, C.slate);
    disc(frame, x, y + 4, 4, [C.red, C.orange, C.yellow][i % 3]);
    rect(frame, x - 1, y + 2, 1, 2, C.cream);
  }
  rect(frame, 0, 184, W, frame.h - 184, C.deepwood);
  rect(frame, 0, 184, W, 2, C.wood);
  for (let x = 46; x < W; x += 92) rect(frame, x, 186, 1, frame.h - 186, C.plank);
}

/** A mark and a number beside it, in the font. */
function stat(frame, art, mark, n, x, y, c) {
  blitBig(frame, art.marks.frames[mark], x, y, 2);
  label(frame, art.font, String(n), x + 18, y, c);
}

function you(frame, s, world, art) {
  const [x, y] = YOU;
  blitBig(frame, art.foes.frames.cook, x + 2, y + 2, 2);
  const bx = x + 72;
  bar(frame, bx, y + 10, 80, 8, s.hp / s.max, C.red, C.deep);
  const hp = `${s.hp}/${s.max}`;
  text(frame, hp, Math.round(bx + 40 - textWidth(hp) / 2), y + 12, C.cream);
  if (s.block > 0) stat(frame, art, "block", s.block, bx, y + 24, C.blue);
  if (s.heat > 0) stat(frame, art, "heat", `+${s.heat}`, bx, y + 44, C.orange);
  if (s.tired > 0) stat(frame, art, "tired", s.tired, bx + 44, y + 24, C.violet);
  s.powers.forEach((id, i) => blitBig(frame, art.icons.frames[world.cards[id].art], bx + i * 18, y + 66, 1));
}

function button(frame, art, [x, y, w, h], words, lit) {
  panel(frame, x, y, w, h, lit ? C.yellow : C.cream, C.ink);
  write(frame, art.font, words, x, y + 4, C.ink, { width: w, align: "center", lines: 1 });
}

/** Where a thing's numbers float up from: [x, y]. */
function placeOf(s, on) {
  if (on === "you") return [YOU[0] + 34, YOU[1] - 8];
  const [kind, arg] = on.split(":");
  if (kind === "foe" && s.mode === "fight") {
    const b = foeBoxes(s)[Number(arg)];
    return b ? [b[0] + b[2] / 2 + 40, b[1] + 44] : null;
  }
  if (kind === "card" && s.mode === "fight") {
    const i = s.piles.hand.indexOf(Number(arg));
    const b = handBoxes(s)[i];
    return b ? [b[0] + b[2] / 2, b[1] - 6] : null;
  }
  return null;
}

/** One frame. opts.hover: the id of the thing under the pointer. */
export function draw(frame, s, world, art, view, opts = {}) {
  const hover = opts.hover ?? null;
  scene(frame, s.t);
  const stage = `FIGHT ${Math.min(s.floor + 1, world.fights.length)}/${world.fights.length}`;
  text(frame, stage, 8, 6, C.steel);
  world.fights.forEach((_, i) => rect(frame, 12 + textWidth(stage) + i * 8, 6, 5, 5, i < s.floor ? C.green : i === s.floor && s.mode !== "won" ? C.yellow : C.slate));
  const deck = `DECK ${Object.keys(s.cards).length}`;
  text(frame, deck, frame.w - 8 - textWidth(deck), 6, C.steel);
  you(frame, s, world, art);

  if (s.mode === "fight") {
    const fb = foeBoxes(s);
    s.foes.forEach((f, i) => {
      if (f.hp <= 0) return;
      const [x, y, w, h] = fb[i];
      if (s.picked !== null && (hover === `foe:${i}` || Math.floor(s.t / 20) % 2 === 0)) {
        const c = hover === `foe:${i}` ? C.yellow : C.steel;
        for (const [cx, cy] of [[x, y + 16], [x + w - 8, y + 16], [x, y + h - 62], [x + w - 8, y + h - 62]]) rect(frame, cx, cy, 8, 2, c);
      }
      drawFoe(frame, art, world.foes[f.id], x, y, { hp: f.hp, max: f.max, block: f.block, tired: f.tired, rage: f.rage, intent: intentOf(world, f), hit: foeHit(world, s, f) });
    });

    disc(frame, 36, 203, 14, C.ink);
    disc(frame, 36, 203, 12, s.energy > 0 ? C.yellow : C.slate);
    write(frame, art.font, String(s.energy), 36 - widthOf(art.font, String(s.energy)) / 2, 195, C.ink);
    blitBig(frame, art.marks.frames.deck, 58, 191, 1);
    text(frame, `DRAW ${s.piles.draw.length}`, 70, 193, C.cream);
    blitBig(frame, art.marks.frames.gone, 58, 205, 1);
    text(frame, `DISCARD ${s.piles.discard.length}`, 70, 207, C.cream);
    if (s.picked !== null) label(frame, art.font, "Choose an enemy", 250, 196, C.yellow);
    button(frame, art, END, "End turn", hover === "end");

    const hb = handBoxes(s);
    const face = (uid, i, lift) => {
      const card = world.cards[s.cards[uid]];
      cardFace(frame, art, card, hb[i][0], hb[i][1] - lift, { lit: lift > 0, dim: card.cost > s.energy, ...(card.deal ? { deal: hitOf(s, card) } : {}) });
    };
    const up = (uid) => (s.picked === uid ? 16 : hover === `card:${uid}` ? 8 : 0);
    s.piles.hand.forEach((uid, i) => up(uid) === 0 && face(uid, i, 0));
    s.piles.hand.forEach((uid, i) => up(uid) > 0 && face(uid, i, up(uid)));
  } else if (s.mode === "reward") {
    rect(frame, 0, 0, frame.w, frame.h, VEIL);
    label(frame, art.font, "Take a card for the rest of the night", 0, 56, C.cream, { width: frame.w, align: "center" });
    const next = world.fights[s.floor].map((id) => world.foes[id].name).join(" and ");
    text(frame, `NEXT: ${next}   HP ${s.hp}/${s.max}`, Math.round(frame.w / 2 - textWidth(`NEXT: ${next}   HP ${s.hp}/${s.max}`) / 2), 80, C.steel);
    offerBoxes(s).forEach(([x, y], i) => cardFace(frame, art, world.cards[s.offer[i]], x, y - (hover === `reward:${i}` ? 6 : 0), { lit: hover === `reward:${i}` }));
    button(frame, art, SKIP, "Skip", hover === "skip");
  } else {
    rect(frame, 0, 0, frame.w, frame.h, VEIL);
    label(frame, art.font, s.mode === "won" ? "The night is yours" : "The stall closes early", 0, 120, s.mode === "won" ? C.yellow : C.red, { width: frame.w, align: "center" });
    const sum = s.mode === "won" ? `HP ${s.hp}/${s.max}   ${s.turns} TURNS   ${Object.keys(s.cards).length} CARDS` : `LOST TO ${world.fights[s.floor].map((id) => world.foes[id].name).join(" AND ")}   FIGHT ${s.floor + 1}/${world.fights.length}`;
    text(frame, sum, Math.round(frame.w / 2 - textWidth(sum) / 2), 148, C.cream);
    button(frame, art, AGAIN, "Again", hover === "again");
  }

  for (const f of s.mode === "fight" ? s.fx : []) {
    const at = placeOf(s, f.on);
    if (!at) continue;
    const age = s.t - f.at;
    const words = f.what === "hit" ? `-${f.n}` : f.what === "blocked" ? "blocked" : "no energy";
    label(frame, art.font, words, Math.round(at[0] - widthOf(art.font, words) / 2), Math.round(at[1] - age / 3), f.what === "hit" ? C.red : f.what === "blocked" ? C.blue : C.orange);
  }
}
