# Artillery: how a game of this kind is made

Two sides take turns to throw things across ground that a blast takes bites out of. One crab at a time walks a little, aims, sets its power and throws; the wind changes every turn. Whoever stood on sand that is gone comes down, into the sea when nothing is left under it.

## The one idea to keep

**A throw is settled on the tick it is thrown.** The hole, the hurt and the falls are in the state at once; `air` holds the flight, and the picture plays it. The rules never wait for the picture.

This is what lets the page throw a match again shot by shot. A replay holds what was held on every tick. If the rules waited for a flight to end, a number that makes flights longer would move every later key to the wrong moment, and the match after the first throw would be another match. Settled at once, the same keys give the same throws (the same crab, aim, power and wind) whatever the numbers do to their flights: drag `gravity` or `blast.size` and the holes and the health are worked out again from the same throws.

So when you add something that takes time to watch (a second blast, a crab that slides), settle it in `shoot` and give the picture what it needs to play it, as `air.hurt` does for the falls.

## Order of work

1. **The throw first, on the firing range.** The scene `range` has one side, no wind and targets at three distances. Play it until a throw feels right: `gravity` and a weapon's `speed` decide how far and how high, `aim.turn` and `aim.charge` how fine the hand is. `derive` (under the sliders) says how far a full throw goes as a share of the level, how long it is in the air and how far the strongest wind moves it. Switch on the layers `fan` and `blast` to see the paths before throwing.
2. **Then the level.** A level is text, a character a tile of 4 px: `#` sand, `%` rock that no blast takes, `r` and `b` where crabs stand; `sea` in its head is the water's height. Its corners are rounded when it is read. `derive` says who can reach whom from where the level put them: a crab that reaches nobody is a level's fault.
3. **Then the weapons**, a row of `data/weapons.json` each. Their board shows every one beside a crab, to scale.
4. **Then count**: `sim "<folder>" --bot gunner --seeds 600 --limit 60000 --keep`, and `sim --targets --keep`. The bot plays both sides; `won` is the first side's (red's), so a fair level is one it wins half the time.

## Where things are

| What | Where |
|---|---|
| What the keys do on a turn: walk, aim, power, pick a weapon, throw | `step` in `src/rules.js` |
| One throw settled: the flight, the blast, the hole, who comes down | `shoot` and `settle` in `src/rules.js` |
| Whose turn is next, the wind, when a match is over | `endTurn` in `src/rules.js` |
| A flight without throwing (the bot, the layers, `derive` use it) | `flight`, `tryShot`, `bestShot` in `src/rules.js` |
| The ground: made from the level, the holes, what is under a point | `engine/terrain.js` |
| A thing thrown: gravity, wind, bounce, fuse; what a blast does at a distance | `engine/shot.js` |
| The picture of a throw in the air, as the sand and crabs were before it | `drawAir` and `shown` in `src/draw.js` |
| The design aids over the game | `layers` and `drawLayers` in `src/draw.js` |
| A weapon's face on its board | `faces` in `src/draw.js` |
| A player made of code | `bots/gunner.js` |

## A weapon's row

`name`, `art` (a frame of `art/shots.sprite`), `speed` (px a second at full power), `wind` (how much of the wind it takes: 0 none), `blast`: `radius`, and the hurt from `centre` (against the crab) down to `edge` (at the radius). Optional: `dig` (the hole's radius when it is not the blast's), `weight` (gravity times this), `bounce` and `fuse` (it bounces, keeping that share of its speed, and goes off after that many seconds), `ammo` (how many a side has; not said: any number).

## What the numbers of a run say

- `won`: the share the first side (red) won. Who throws first is the seed's choice, so this is the level's lean alone.
- `with` → `threw first`: points of winning that throwing first is worth. `second.hp` gives the side that throws second a little more health: move it until this is near 0.
- `with` → `a stuck crab`, and the target `had.a stuck crab`: the share of matches in which some crab had a turn with nobody it could hurt, whatever it threw (`canHurt`; the play board's list of what happened says `stuck` on that tick).
- `score.turns`: how long a match is. `score.hit`: the share of throws that hurt someone on the other side.
- `score.<weapon>.throws` and `score.<weapon>.hurt a throw`: how often each weapon is thrown and what a throw of it did. The weapons' board shows these under each face. A weapon that is never thrown is worth less than the others in every place the bot stood in.
- To watch the bot: `sim` keeps a replay of a match won and of one lost; `shot "<folder>" --replay <file> --tick …` draws moments of it, `--layer fan,blast,reach` with the design aids.
- The bot looks for the throw that does most and then aims a little off (`--opt err=5`, or `--opt red=3 --opt blue=8` for a sharp side against a wild one). It does not know its own hand shakes, so it throws a small sharp blast where a person would take the wide one; and it never digs someone into the sea on purpose.

## What usually goes wrong

- **A crab that can do nothing.** In a pit deeper than `walk.climb` with walls a throw cannot clear, or behind a hill no power carries over. `derive` shows it for the level as written; in a match, switch on the layer `reach`; over many matches, `had.a stuck crab` counts it. Make holes shallower (`blast.size`, a weapon's `dig`), the climb higher, or give every side a weapon that goes straight up and over.
- **A crab placed on a slope.** One behind its hill's top is shielded from every throw that is not steep; one on the facing slope has sand over its head and no throw at all. Put crabs on flat ground or on a top, then count: `had.a stuck crab`, and how each crab ends.
- **The level leans to one side.** Count how each crab ends, not only who wins: the usual cause is one crab that is hard to reach, or one that stands on thin sand over the sea. Move it in the level's text and count again.
- **Throwing first decides the match.** It does when matches are short: fewer, stronger throws. More health, weaker blasts or a wilder hand make it matter less; `second.hp` pays for what is left.
- **The wind does not matter, or is all that matters.** Read `derive`: the strongest wind should move a full throw by a few crabs, not by a tenth of one and not by half the level.
- **Sides are numbered from the edge inwards** (`red#1` and `blue#1` are the rearmost of each). Numbering both from the left makes one side's first crab its front one and the other's its rear one, and a mirrored level stops being fair.
- **Something that waits for the picture.** See the one idea above.

## Growing it

- Another weapon: a row, a frame of art. Another level: a file and a scene. More crabs a side: more `r` and `b` in the level.
- A game in another language: the names in the data, `nameOf` and the words in `src/draw.js`, then `font "<folder>"`.
- A side played by the machine in the game itself: on its turn, let `step` take `bestShot` and throw, the way the bot does.
- A weapon of another kind (one that pushes instead of hurting, one that adds sand): a field in its row, and its case in `shoot`. Sand added is a hole of another sign: keep it in the state the same way.
- A level wider than the screen: `view` in `src/draw.js` (there is none here: the screen is the level) and things' boxes in the level's own px.
- What two games both needed belongs in the engine library: `engine promote`.
