// engine/bounce.js · v1 · rules
// Tiles that throw a body up when it comes down on them: a spring, a mushroom, a drum.
// A body walking into one from the side is thrown too: it only must not be rising.

import { tilesIn } from "./tilemap.js";

/**
 * Throws `body` up at `speed` when its feet are on a tile of that `kind` and it is not
 * rising. `top`: how far below the tile's top edge the pad's surface is (px).
 * Returns the tile it met ({c, r, ch, kind}), or null.
 */
export function bounceOff(body, map, kind, speed, top = 4) {
  if (body.vy < 0) return null;
  const mid = body.x + body.w / 2;
  const feet = body.y + body.h;
  for (const t of tilesIn(map, body.x, body.y, body.w, body.h)) {
    if (t.kind !== kind) continue;
    if (mid < t.c * map.tile - 2 || mid > (t.c + 1) * map.tile + 2) continue;
    if (feet < t.r * map.tile + top) continue;
    body.vy = -speed;
    body.ground = false;
    body.coyote = 0;
    body.thrown = true;
    return t;
  }
  return null;
}

/** How high a pad throws, in tiles. */
export const bounceHeight = (speed, gravity, tile = 16) => (speed * speed) / (2 * gravity) / tile;
