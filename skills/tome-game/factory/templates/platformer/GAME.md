# Sprout

A small side-view run and jump game. Sprout crosses a wood at night to reach the lamp at its end.

## What the player does

- Runs left and right, jumps. A short press is a short hop, a held one the full jump.
- Collects fireflies on the way (they only count).
- Jumps on a beetle's back to beat it. Touching it any other way, the thorns, or a fall into a pit sends Sprout back to the start.

## What it should feel like

- The jump is forgiving: it still comes a moment after the edge is left, and a press just before landing is kept.
- A first run reaches the lamp in about ten seconds without stopping. Nobody should need a second try for the first gap.

## Scenes

- `1-1` Night wood: the level.
- `jump-room`: a flat room with steps and gaps of known sizes, for settling the jump.

## Numbers

The sliders are the tweaks `src/rules.js` declares; `data/tuning.json` holds the values in use. The targets in `game.json` say what a steady bot should manage: `sim --targets` counts.
