// engine/pointer.js · v1 · web
// The mouse or a finger on the game's canvas, in the game's own pixels: where it is, and
// the clicks since last asked. With the rules' `things`, a click becomes the id of what was
// clicked: the input {tap: id}.

/** canvas: the element; size: the game's [w, h]. */
export function pointer(canvas, [w, h]) {
  let at = null;
  let clicks = [];
  const where = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h];
  };
  const move = (e) => (at = where(e));
  const leave = () => (at = null);
  const down = (e) => {
    if (e.button === 0) clicks.push(where(e));
    e.preventDefault();
  };
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", down);
  canvas.style.touchAction = "none";
  return {
    /** Where the pointer is, or null when it is not over the game. */
    at: () => at,
    /** The clicks since the last call, the oldest first. */
    taken() {
      const out = clicks;
      clicks = [];
      return out;
    },
    /** Of things that can be clicked (`tap`), the one over the others at a point: its id, or null. view: the picture's corner. */
    hit(things, point, view = [0, 0]) {
      if (!point) return null;
      const [x, y] = [point[0] + view[0], point[1] + view[1]];
      return things.filter((t) => t.tap && x >= t.box[0] && x < t.box[0] + t.box[2] && y >= t.box[1] && y < t.box[1] + t.box[3]).pop()?.id ?? null;
    },
    stop() {
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", down);
    },
  };
}
