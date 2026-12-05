// engine/shot.js · v1 · rules
// A thing thrown: where it flies under gravity and a side wind, tick by tick, until it meets
// something solid (or bounces off it until its fuse runs out), and what a blast there does
// to what stands near. Nothing here knows what the ground is made of: `solid(x, y)` says.

/** The speed [vx, vy] of a throw: `angle` degrees above the horizon, `face` 1 right or -1 left, y grows downward. */
export function launch(angle, speed, face = 1) {
  const a = (angle * Math.PI) / 180;
  return [Math.cos(a) * speed * face, -Math.sin(a) * speed];
}

/**
 * One throw flown to its end. from: [x, y]; v: [vx, vy] px a second;
 * o: {solid(x, y), gravity, push (sideways, px/s²), hz, out(x, y) → true where it is lost
 *     (the sea, far off the side), bounce (0: it stops at the first touch; else the share of
 *     its speed a bounce keeps), fuse (seconds; with a bounce: when it goes off),
 *     normal(x, y) → the ground's face there (for a bounce), touch(x, y) → true where it
 *     goes off at once whatever its fuse (a body), most (ticks), trace (false: no path kept,
 *     for trying many throws)}.
 * → {path: [[x, y]…] one a tick, hit: [x, y] or null (lost), ticks, why: "hit" | "touch" | "fuse" | "out"}.
 */
export function fly(from, v, o) {
  const dt = 1 / (o.hz ?? 60);
  const most = o.most ?? 900;
  const fuse = o.bounce > 0 && o.fuse > 0 ? Math.round(o.fuse / dt) : 0;
  let [x, y] = from;
  let [vx, vy] = v;
  let rest = false;
  const path = [[x, y]];
  const keep = o.trace !== false;
  for (let t = 1; t <= most; t++) {
    if (!rest) {
      vx += (o.push ?? 0) * dt;
      vy += o.gravity * dt;
      // Short steps, so a fast throw does not pass through thin ground.
      const n = Math.max(1, Math.ceil(Math.hypot(vx, vy) * dt));
      for (let i = 0; i < n; i++) {
        const px = x + (vx * dt) / n;
        const py = y + (vy * dt) / n;
        if (o.touch?.(px, py)) return path.push([px, py]), { path, hit: [px, py], ticks: t, why: "touch" };
        if (!o.solid(px, py)) {
          x = px;
          y = py;
          continue;
        }
        if (!fuse) return path.push([px, py]), { path, hit: [px, py], ticks: t, why: "hit" };
        // A bounce: the speed turned about the ground's face, some of it lost.
        const [nx, ny] = o.normal ? o.normal(px, py) : [0, -1];
        const into = vx * nx + vy * ny;
        if (into < 0) {
          vx = (vx - 2 * into * nx) * o.bounce;
          vy = (vy - 2 * into * ny) * o.bounce;
        } else {
          vx *= o.bounce;
          vy *= o.bounce;
        }
        if (Math.hypot(vx, vy) < 14) rest = true;
        break;
      }
    }
    if (keep) path.push([x, y]);
    else path[0] = [x, y];
    if (o.out?.(x, y)) return { path, hit: null, ticks: t, why: "out" };
    if (fuse && t >= fuse) return { path, hit: [x, y], ticks: t, why: "fuse" };
  }
  return { path, hit: fuse ? [x, y] : null, ticks: most, why: fuse ? "fuse" : "out" };
}

/**
 * What a blast does to a body: `centre` when it goes off against it, down to `edge` at the
 * blast's `radius` from its skin, nothing beyond. at: where it went off; point: the body's
 * middle; body: its own radius.
 */
export function blastHurt(blast, at, point, body = 0) {
  const d = Math.max(0, Math.hypot(at[0] - point[0], at[1] - point[1]) - body);
  if (!(blast.radius > 0) || d > blast.radius) return 0;
  return Math.round(blast.edge + (blast.centre - blast.edge) * (1 - d / blast.radius));
}

/** How far a throw lands on flat ground with no wind, and how long it is in the air: {reach (px), seconds}. */
export function flatReach(speed, angle, gravity) {
  const a = (angle * Math.PI) / 180;
  return { reach: (speed * speed * Math.sin(2 * a)) / gravity, seconds: (2 * speed * Math.sin(a)) / gravity };
}
