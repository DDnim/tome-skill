// engine/loop.js · v1 · web
// The game's clock in a browser: `update` a fixed number of times a second however fast the
// screen draws, then `render` once a screen frame. Returns what stops it.

export function run({ hz = 60, update, render }) {
  const step = 1 / hz;
  let last = performance.now();
  let owed = 0;
  let id = 0;
  const frame = (now) => {
    owed += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (owed >= step) {
      update();
      owed -= step;
    }
    render();
    id = requestAnimationFrame(frame);
  };
  id = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(id);
}
