// engine/ui.js · v1 · draw
// The plain parts of a screen that is read more than watched: a panel, a bar that shows a
// share, and a small image drawn large.

import { rect, px } from "./pixels.js";

/** A filled panel with a border one pixel thick and its four corners cut. */
export function panel(frame, x, y, w, h, fill, edge = null) {
  rect(frame, x + 1, y, w - 2, h, edge ?? fill);
  rect(frame, x, y + 1, w, h - 2, edge ?? fill);
  if (edge) rect(frame, x + 1, y + 1, w - 2, h - 2, fill);
}

/** A bar: `share` (0 to 1) of it filled from the left. */
export function bar(frame, x, y, w, h, share, full, empty) {
  rect(frame, x, y, w, h, empty);
  rect(frame, x, y, Math.round(w * Math.max(0, Math.min(1, share))), h, full);
}

/** An image ({w, h, data}) drawn k times as large; its clear pixels leave what is there. flip: mirrored. */
export function blitBig(frame, img, x, y, k = 2, flip = false) {
  if (!img) return;
  for (let sy = 0; sy < img.h; sy++)
    for (let sx = 0; sx < img.w; sx++) {
      const s = (sy * img.w + sx) * 4;
      const a = img.data[s + 3];
      if (a === 0) continue;
      const c = [img.data[s], img.data[s + 1], img.data[s + 2], a];
      const tx = x + (flip ? img.w - 1 - sx : sx) * k;
      if (a === 255) rect(frame, tx, y + sy * k, k, k, c);
      else for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) px(frame, tx + i, y + sy * k + j, c);
    }
}
