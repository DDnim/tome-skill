// engine/input.js · v1 · web
// The keyboard as the game's own words: `keys` says which keys mean what
// ({jump: ["Space", "KeyW"]}, by `KeyboardEvent.code`), `held()` gives {jump: true, …} for a tick.

export function keyboard(keys, target = window) {
  const down = new Set();
  const names = Object.entries(keys);
  const mine = (code) => names.some(([, codes]) => codes.includes(code));
  const press = (e) => {
    if (!mine(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
    down.add(e.code);
    e.preventDefault();
  };
  const release = (e) => down.delete(e.code);
  const clear = () => down.clear();
  target.addEventListener("keydown", press);
  target.addEventListener("keyup", release);
  target.addEventListener("blur", clear);
  return {
    held() {
      const out = {};
      for (const [name, codes] of names) if (codes.some((c) => down.has(c))) out[name] = true;
      return out;
    },
    stop() {
      target.removeEventListener("keydown", press);
      target.removeEventListener("keyup", release);
      target.removeEventListener("blur", clear);
    },
  };
}
