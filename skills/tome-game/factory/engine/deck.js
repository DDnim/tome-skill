// engine/deck.js · v1 · rules
// A deck of cards as piles of ids: the pile drawn from, the hand, the discards, and what has
// left the game. Drawing from an empty pile shuffles the discards back in. Cards are any
// ids (numbers or text); what a card does is the game's own business.

import { shuffle } from "./rng.js";

/** The piles at the start: every card in the draw pile, shuffled. at: where the seed is kept (the state). */
export const makePiles = (ids, at) => ({ draw: shuffle(at, ids), hand: [], discard: [], gone: [] });

/** Draws n cards into the hand (no more than `most` in a hand). Returns the cards drawn. */
export function drawCards(piles, n, at, most = 10) {
  const got = [];
  for (let i = 0; i < n && piles.hand.length < most; i++) {
    if (piles.draw.length === 0) {
      if (piles.discard.length === 0) break;
      piles.draw = shuffle(at, piles.discard);
      piles.discard = [];
    }
    const card = piles.draw.pop();
    piles.hand.push(card);
    got.push(card);
  }
  return got;
}

/** Takes a card out of the hand and puts it on a pile ("discard", "gone" or "draw"); false when it was not in the hand. */
export function playFromHand(piles, card, to = "discard") {
  const i = piles.hand.indexOf(card);
  if (i === -1) return false;
  piles.hand.splice(i, 1);
  piles[to].push(card);
  return true;
}

/** The whole hand onto the discards. */
export function discardHand(piles) {
  piles.discard.push(...piles.hand);
  piles.hand = [];
}
