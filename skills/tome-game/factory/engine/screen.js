// engine/screen.js · v1 · web
// Shows a frame of pixels on a <canvas>, each pixel a whole number of screen pixels, sharp.

import { makeFrame } from "./pixels.js";

/** canvas: the element; w, h: the game's size; scale: screen pixels a pixel (0: as large as fits the window). */
export function makeScreen(canvas, w, h, scale = 0) {
  const frame = makeFrame(w, h);
  const ctx = canvas.getContext("2d");
  const image = new ImageData(frame.data, w, h);
  canvas.width = w;
  canvas.height = h;
  canvas.style.imageRendering = "pixelated";
  const fit = () => {
    const s = scale || Math.max(1, Math.floor(Math.min(innerWidth / w, innerHeight / h)));
    canvas.style.width = `${w * s}px`;
    canvas.style.height = `${h * s}px`;
  };
  fit();
  if (!scale) addEventListener("resize", fit);
  return { frame, show: () => ctx.putImageData(image, 0, 0) };
}
