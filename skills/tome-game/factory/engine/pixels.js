// engine/pixels.js · v1 · draw
// A frame is plain pixels: {w, h, data} with four numbers (red, green, blue, alpha) a pixel.
// Everything a game draws is written into one; the page shows it and a script saves it as a
// PNG, so both see the same picture. A colour is [r, g, b] or [r, g, b, a], 0 to 255.

export const makeFrame = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });

/** "#rrggbb" → [r, g, b, 255]. */
export const rgba = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];

export function px(f, x, y, c) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  const i = (y * f.w + x) * 4;
  const a = c[3] ?? 255;
  if (a >= 255) {
    f.data[i] = c[0];
    f.data[i + 1] = c[1];
    f.data[i + 2] = c[2];
    f.data[i + 3] = 255;
  } else if (a > 0) {
    const k = a / 255;
    f.data[i] += (c[0] - f.data[i]) * k;
    f.data[i + 1] += (c[1] - f.data[i + 1]) * k;
    f.data[i + 2] += (c[2] - f.data[i + 2]) * k;
    f.data[i + 3] = Math.max(f.data[i + 3], a);
  }
}

/** A filled box. */
export function rect(f, x, y, w, h, c) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(f.w, Math.round(x) + Math.round(w));
  const y1 = Math.min(f.h, Math.round(y) + Math.round(h));
  const solid = (c[3] ?? 255) >= 255;
  for (let yy = y0; yy < y1; yy++)
    for (let xx = x0; xx < x1; xx++) {
      if (!solid) px(f, xx, yy, c);
      else {
        const i = (yy * f.w + xx) * 4;
        f.data[i] = c[0];
        f.data[i + 1] = c[1];
        f.data[i + 2] = c[2];
        f.data[i + 3] = 255;
      }
    }
}

export const fill = (f, c) => rect(f, 0, 0, f.w, f.h, c);

/** The outline of a box, one pixel thick. */
export function box(f, x, y, w, h, c) {
  rect(f, x, y, w, 1, c);
  rect(f, x, y + h - 1, w, 1, c);
  rect(f, x, y, 1, h, c);
  rect(f, x + w - 1, y, 1, h, c);
}

export function line(f, x0, y0, x1, y1, c) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 4096; n++) {
    px(f, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** A filled circle. */
export function disc(f, cx, cy, r, c) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) px(f, x, y, c);
}

/** Copies an image ({w, h, data}) into the frame at x, y; its clear pixels leave what is there. flip: mirrored. */
export function blit(f, img, x, y, flip = false) {
  x = Math.round(x);
  y = Math.round(y);
  for (let sy = 0; sy < img.h; sy++) {
    const ty = y + sy;
    if (ty < 0 || ty >= f.h) continue;
    for (let sx = 0; sx < img.w; sx++) {
      const tx = x + (flip ? img.w - 1 - sx : sx);
      if (tx < 0 || tx >= f.w) continue;
      const s = (sy * img.w + sx) * 4;
      const a = img.data[s + 3];
      if (a === 0) continue;
      const t = (ty * f.w + tx) * 4;
      if (a === 255) {
        f.data[t] = img.data[s];
        f.data[t + 1] = img.data[s + 1];
        f.data[t + 2] = img.data[s + 2];
        f.data[t + 3] = 255;
      } else px(f, tx, ty, [img.data[s], img.data[s + 1], img.data[s + 2], a]);
    }
  }
}
