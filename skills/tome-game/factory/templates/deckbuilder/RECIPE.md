# Deckbuilder: how a game of this kind is made

A run of card fights: a deck drawn hand by hand, energy to play cards, enemies that show what they will do, a card to take after each fight. Nothing moves by itself: the only input is what the player clicks.

## Order of work

1. **One fight first, in a fight room.** A scene with one enemy and the starting deck (`inspector` here). Play it by hand until a turn feels like a choice: more good cards in hand than energy to play them. The tweaks that matter are `energy`, `hand` and the enemy's hit; `derive` says what a point of energy buys.
2. **Then the enemies' plans.** An enemy is a row of `data/enemies.json`: its health and the steps it repeats. A plan the player can read and answer (a big hit announced a turn ahead) is worth more than a bigger number.
3. **Then the cards.** A row of `data/cards.json` each; what a card does is its numbers, and the words on its face are made from them (`describe` in `src/rules.js`). A new card needs a picture: a frame in `art/icons.sprite`, named in its `art`.
4. **Then the run**: the order of fights in the scene (`fights` in `game.json`), how much a won fight heals (`rest`), which cards are offered (`pool`: `common` or `rare`; `start`: how many of it the starting deck holds).
5. **Count before believing**: `sim "<folder>" --bot greedy --scene night --seeds 1000 --keep`, then `sim --targets --keep`. The boards under Simulations show how far the runs got and what each card did to winning.

## Where things are

| What | Where |
|---|---|
| What a click does: play a card, pick a target, end the turn, take a reward | `act` in `src/rules.js` |
| What a card does when played; what a power answers | `play` in `src/rules.js` |
| What the enemies do on their turn | `endTurn` in `src/rules.js` |
| The words on a card, made from its numbers | `describe` in `src/rules.js` |
| Where everything is on the screen (the boxes a click meets) | the constants at the top of `src/rules.js`, and `things` |
| The piles: draw, hand, discard, gone | `engine/deck.js` |
| A card's face, an enemy's, the whole screen | `cardFace`, `drawFoe`, `draw` in `src/draw.js` |
| The cards and the enemies | `data/cards.json`, `data/enemies.json` |
| A player made of code | `bots/greedy.js` |

## A card's row

`name`, `type` (`attack`, `skill`, `power`), `cost`, `art`, and what it does: `deal` (a hit on one enemy; `times` for several), `block`, `draw`, `heat` (adds to every hit for the fight), `tire` (the enemy's hits lose a share for that many turns), `energy`, `exhaust` (gone for the fight once played). A power stays in play: `each` (`attack` or `skill`) and what it gives every time such a card is played, `limit` times a turn. A new effect is a field here, a few lines in `play`, and a phrase in `describe`.

An enemy's row: `name`, `hp`, `art`, and `plan`: steps of `{attack, times}`, `{block}`, `{tire}`, `{rage}` (its hits grow), repeated in order.

## What the numbers of a run say

- `stages`: for each fight, the share of runs that got there and won it, and the health left. The run should lose people where you mean it to: a wall where the health left drops to a third, not a slow leak from the first fight.
- `with`: for each card taken as a reward, the win rate of the runs that had it less that of the runs that did not. The bot takes a card without judging it, so this compares like with like; still, runs that got further took more cards, so every card leans a little positive. A card far below the others is a card a plain player is worse off holding.
- To watch the bot play: `sim "<folder>" --bot greedy --seeds 3 --opt pace=20 --limit 20000` keeps a replay of a won and of a lost night, slow enough to follow; `shot --replay <file> --tick …` draws moments of it. `--opt take=none` plays with the starting deck alone.
- The bot blocks what is coming and otherwise hits. It does not plan a turn ahead or build a deck: a card that only pays off with planning will look weak in its hands. Decide whether that is the card's fault before changing it.

## What usually goes wrong

- **Health is the only thing that carries over, so small numbers decide everything.** A point more on every enemy hit moved this template from nine nights won in ten to none. Change one row at a time and count again.
- **Defence cards decide the run and attack cards do nothing** (or the other way round). Look at `with`: if every block card is +20 and every attack card is around 0, the fights are too long, and what kills is running out of health, not of time.
- **A card that reads well and plays badly.** Two energy for a little more than two one-energy cards is worse than them: it is one card of a hand of five. Price a card against the hand it sits in.
- **Words that no longer match the numbers.** Never type what a card does beside its numbers: `describe` makes the words, and the hand shows the hit as it would land now (heat, tired).
- **Text that does not fit a card.** A card holds three lines of 11 Latin or 5 Chinese characters: say less, or make the card larger (`CARD` in `src/rules.js`, and `HAND` with it).
- **A thing that can not be clicked.** Only a thing with `tap: true` takes a click, and of two under the pointer the one later in `things` wins: list them in the order they are drawn.

## Growing it

- Another enemy or card: a row of data and a frame of art. Another night: a scene with its own `fights`.
- A game in another language: write the names in the data and the words in `describe` and `draw`, then run `font "<folder>"`: the font file takes the glyphs of every character the files use.
- A map of rooms to choose from, shops, relics that last the run: state in `init`, a mode beside `fight` and `reward` in `act`, boxes in `things`, a screen in `draw`.
- Upgrading a card, removing one: a reward of another kind, offered the same way.
- What two games both needed belongs in the engine library: `engine promote`.
