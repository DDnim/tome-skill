// engine/camera.js · v1 · draw
// Where the picture looks: the top-left corner of the view in the world, following a point
// and stopping at the world's edges.

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * The view's corner [x, y] that keeps `point` at `anchor` of the view (0.5, 0.5 is the middle).
 * A world smaller than the view sits at the bottom, centred sideways.
 */
export function follow(point, view, world, anchor = [0.42, 0.6]) {
  const x = world[0] <= view[0] ? Math.round((world[0] - view[0]) / 2) : clamp(Math.round(point[0] - view[0] * anchor[0]), 0, world[0] - view[0]);
  const y = world[1] <= view[1] ? world[1] - view[1] : clamp(Math.round(point[1] - view[1] * anchor[1]), 0, world[1] - view[1]);
  return [x, y];
}
