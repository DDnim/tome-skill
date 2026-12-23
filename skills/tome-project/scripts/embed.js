// What a page does the same as every other page in an app's shell
// (docs/EMBED.md, sections 9–12). Served by the page server at
// /__tome/embed.js; every skill has a copy (scripts/sync-shared.mjs).

const lastOf = (x) => x.messages[x.messages.length - 1];
/** How long an agent that took a comment and said nothing since counts as working on it. */
const WORKING_MS = 15 * 60 * 1000;

/** What a comment waits for, as a shell shows it. */
export function threadState(x, now = Date.now()) {
  if (x.resolved) return "resolved";
  if (lastOf(x)?.from !== "user") return "answered";
  if (!x.sent) return "pending";
  if (!x.taken) return "queued";
  const spoke = x.steps?.length ? x.steps[x.steps.length - 1].at : x.taken;
  return now - Date.parse(spoke) < WORKING_MS ? "working" : "taken";
}

/**
 * The page's side of a shell. `host`: `window.tomeHost`; `tell(type, fields)`: how the page
 * tells it something. → {on, beside, tell, threads}; without a shell nothing is told.
 */
export function shellOf(host, tell) {
  const on = Number(host?.shell) >= 1;
  if (on) document.documentElement.classList.add("shelled");
  const told = {};
  return {
    on,
    beside,
    /** One of the page's values, told when it is not what was told last. */
    tell(type, value) {
      if (!on) return;
      const now = JSON.stringify(value);
      if (told[type] === now) return;
      told[type] = now;
      tell(type, value);
    },
    /** The `threads` value: the open comments. `nameOf(anchor)` → {board, where, actions?} in words (null: the whole work). */
    threads(list, { active = null, listening = false, nameOf }) {
      return {
        active,
        listening: Boolean(listening),
        items: list
          .filter((x) => !x.resolved)
          .map((x) => ({ id: x.id, n: x.n, state: threadState(x), ...nameOf(x.anchor ?? null), messages: x.messages.map(({ from, text, at }) => ({ from, text, at })), steps: x.steps ?? [], at: lastOf(x)?.at ?? x.at ?? null })),
      };
    },
  };
}

/**
 * Where a box of `w` × `h` goes beside `place` inside `room` (both {left, top, right, bottom}, in the same
 * numbers): right of it, left of it, under it, over it; on it only when nothing else has the room.
 */
export function beside(place, room, w, h, gap = 10, edge = 8) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const x = clamp(place.left, room.left + edge, room.right - w - edge);
  const y = clamp(place.top - 8, room.top + edge, room.bottom - h - edge);
  if (place.right + gap + w <= room.right - edge) return { left: place.right + gap, top: y };
  if (place.left - gap - w >= room.left + edge) return { left: place.left - gap - w, top: y };
  if (place.bottom + gap + h <= room.bottom - edge) return { left: x, top: place.bottom + gap };
  if (place.top - gap - h >= room.top + edge) return { left: x, top: place.top - gap - h };
  return { left: x, top: y };
}
