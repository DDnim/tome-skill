// engine/layout.js · v1 · rules
// Where things are put: boxes in a row, and what is under a point. Rules say where the
// things are (their boxes are what a click meets), and the picture draws them there.

/**
 * n boxes of size [w, h] in a row inside the area [x, y, width], centred. They stand `gap`
 * apart while they fit; more than fit overlap evenly, each later one over the one before.
 */
export function rowBoxes(n, [w, h], [x, y, width], gap = 4) {
  if (n <= 0) return [];
  const step = n === 1 ? 0 : Math.min(w + gap, (width - w) / (n - 1));
  const x0 = x + (width - (w + step * (n - 1))) / 2;
  return Array.from({ length: n }, (_, i) => [Math.round(x0 + i * step), y, w, h]);
}

/** Whether a point is inside a box [x, y, w, h]. */
export const inBox = (box, [px, py]) => px >= box[0] && px < box[0] + box[2] && py >= box[1] && py < box[1] + box[3];

/** Of the things ({box, …}) under a point, the last in the list: the one drawn over the others. */
export const topAt = (things, at) => things.filter((t) => inBox(t.box, at)).pop() ?? null;
