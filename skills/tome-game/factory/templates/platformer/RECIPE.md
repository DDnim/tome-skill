# Platformer: how a game of this kind is made

A side-view game on a grid of tiles: a body that runs and jumps, a level written as text, things placed in it.

## Order of work

1. **The jump first, in the jump room.** Open `jump-room`, move `jump.speed`, `gravity` and `run.speed` until the hero feels right, and read what they mean in tiles (jump height, reach, air time). Everything else is measured in these: a gap is "a reach minus one", a ledge "a jump height minus a half".
2. **Then the level.** Write `levels/<name>.txt` with gaps and steps sized from those numbers. One new idea a screen (a gap, then a gap with an enemy, then both and thorns). The first screen has nothing that kills.
3. **Then the things in it**: enemies in `data/enemies.json`, how each moves in `src/rules.js`.
4. **Then the art**: `art/palette.txt` first, then the sheets. Grey boxes are fine until the feel is settled.
5. **Count before believing**: `sim --targets`. The bot is not a good player, it is a steady one.

## Where things are

| What | Where |
|---|---|
| What a tick does (move, hit, die, win) | `src/rules.js` |
| The body: run, jump, coyote time, jump buffer | `engine/body.js` |
| Tiles: what is solid, what hurts, what is the goal | the legend of each `levels/*.txt` (the kind column) |
| What is drawn, the camera | `src/draw.js` |
| Kinds of enemy | `data/enemies.json` |
| A player made of code | `bots/runner.js` |

## The kinds a legend may use

`solid` (stood on, walked into), `hurt` (kills on touch), `goal` (ends the level), `start` (where the hero begins), `pick` (collected), `enemy` (its sprite names a kind of `data/enemies.json`). A new kind is a line in the legend and a few lines in `step`.

## What usually goes wrong

- **A gap nobody clears.** Wider than the reach under the tuning in use: `derive` says the reach in tiles; keep a tile of slack.
- **An enemy right after a gap.** The player lands on it with no time to see it. Move it three tiles on, or make it walk away from the landing.
- **A death far from its cause.** If a run often dies somewhere, look at the tiles before it, not at it: the bot's lost replays (`sim --bot`) show the last second.
- **Tuning the level to the jump, then changing the jump.** After the jump changes, run `sim --targets` again and walk the level once: every gap was sized from the old numbers.

## Growing it

- Another level: a file in `levels/`, a scene in `game.json`.
- A spring or a bounce pad: the library's `bounce` module (`engine pull "<folder>" bounce`): a kind in the legend, one call in `step` after the body has moved, a tweak for how hard it throws. A wall higher than a jump then needs a pad before it: let `sim --targets` say whether the bot still gets through.
- A moving platform, a key and a door: a kind in the legend, state in `init`, a few lines in `step`, a box in `things`, a frame in `art/`.
- What two games both needed belongs in the engine library: `engine promote`.
