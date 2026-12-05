// Counting runs: one run played by a bot until the game says it is over, many of them added
// up, and a target held against the sum. The same in the page and in Node: nothing here
// touches a screen or a disk.
import { Run } from "./run.mjs";

const round = (v, n = 2) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10 ** n) / 10 ** n : v);
const sorted = (list) => [...list].sort((a, b) => a - b);
const at = (list, share) => list[Math.min(list.length - 1, Math.floor(list.length * share))];
const numbers = (list) => list.filter((v) => typeof v === "number" && Number.isFinite(v));

/** A list of numbers as five of them: {min, q1, median, q3, max}, or null when it is empty. */
export function spread(list, n = 2) {
  const s = sorted(numbers(list));
  return s.length ? { min: round(s[0], n), q1: round(at(s, 0.25), n), median: round(at(s, 0.5), n), q3: round(at(s, 0.75), n), max: round(s[s.length - 1], n) } : null;
}

/**
 * One run of a scene played by a bot's module (`start(world, tuning, seed, opts)` gives the
 * function that answers a state with an input), until `status()` says it is over or `cap`
 * ticks. → {run, record}; record: {seed, won, why, ticks, score, stages, with}.
 *
 * What `status()` may say besides {over, won, why, score}:
 *   stages: [{name, passed, …numbers}]  the parts of the run it got to, in order (a fight, a floor)
 *   with:   [name…]                     what this run had that others may not (the cards it took)
 */
export function playRun(g, s, mod, seed, opts = {}, cap = 3600) {
  const run = new Run(g, s.scene, s.world, { seed, light: true });
  const play = mod.start(s.world, run.tuning, seed, opts);
  let st = run.status();
  while (run.tick < cap && !st?.over) {
    run.step(play(run.state, s.world, run.tuning));
    st = run.status();
  }
  const won = Boolean(st?.won);
  const stages = (Array.isArray(st?.stages) ? st.stages : []).filter((x) => x && typeof x.name === "string").slice(0, 200);
  const having = [...new Set((Array.isArray(st?.with) ? st.with : []).filter((x) => typeof x === "string"))].slice(0, 400);
  return { run, record: { seed, won, why: st?.over ? (st.why ?? (won ? "won" : "lost")) : "ran out of time", ticks: run.tick, score: st?.score ?? {}, stages, with: having } };
}

/**
 * Many runs added up. → {runs, won, share, seconds, seconds_of, ends, score, stages, with}.
 *   ends:   {why: how many runs ended so}, the most common first
 *   score:  {name: {min, q1, median, q3, max}}
 *   stages: [{name, reached, passed, share, ended, values: {name: five numbers, of the runs that passed}}]
 *   with:   [{name, runs, share, won_with, won_without, delta}] (delta: points of win rate, with less without)
 */
export function tally(records, tick = 60) {
  const n = records.length;
  const won = records.filter((r) => r.won);
  const ends = {};
  for (const r of records) ends[r.why] = (ends[r.why] ?? 0) + 1;
  const score = {};
  for (const name of new Set(records.flatMap((r) => Object.keys(r.score ?? {})))) score[name] = spread(records.map((r) => r.score[name]));
  const order = [];
  const byStage = new Map();
  for (const r of records)
    r.stages.forEach((st, i) => {
      if (!byStage.has(st.name)) {
        byStage.set(st.name, { name: st.name, reached: 0, passed: 0, ended: 0, values: {} });
        order.push(st.name);
      }
      const b = byStage.get(st.name);
      b.reached++;
      if (st.passed) {
        b.passed++;
        for (const [k, v] of Object.entries(st)) if (typeof v === "number" && Number.isFinite(v)) (b.values[k] ??= []).push(v);
      } else if (i === r.stages.length - 1) b.ended++;
    });
  const stages = order.map((name) => {
    const b = byStage.get(name);
    return { name, reached: b.reached, passed: b.passed, share: round(b.passed / b.reached, 3), ended: b.ended, values: Object.fromEntries(Object.entries(b.values).map(([k, list]) => [k, spread(list)])) };
  });
  const tags = new Map();
  for (const r of records) for (const name of r.with) tags.set(name, (tags.get(name) ?? 0) + 1);
  const having = [...tags.entries()].map(([name, runs]) => {
    const inWon = won.filter((r) => r.with.includes(name)).length;
    const wonWith = inWon / runs;
    const wonWithout = n - runs > 0 ? (won.length - inWon) / (n - runs) : null;
    return { name, runs, share: round(runs / n, 3), won_with: round(wonWith, 3), won_without: round(wonWithout, 3), delta: wonWithout === null ? null : round((wonWith - wonWithout) * 100, 1) };
  });
  having.sort((a, b) => (b.delta ?? -1e9) - (a.delta ?? -1e9) || (a.name < b.name ? -1 : 1));
  return {
    runs: n,
    won: won.length,
    share: n ? round(won.length / n, 3) : 0,
    seconds: spread((won.length ? won : records).map((r) => r.ticks / tick)),
    seconds_of: won.length ? "the runs won" : "every run (none was won)",
    ends: Object.fromEntries(Object.entries(ends).sort((a, b) => b[1] - a[1])),
    score,
    stages,
    with: having,
  };
}

/**
 * What a target's `of` names in a sum: a number, null when the sum has none, undefined when
 * `of` is no such thing. won · seconds · score.<name> · stage.<name> (the share that passed
 * it, of the runs that got there) · stage.<name>.<value> (its median) · with.<name> (the delta)
 * · had.<name> (the share of runs that had it; 0 when none did).
 */
export function measure(sum, of) {
  if (of === "won") return sum.share;
  if (of === "seconds") return sum.seconds?.median ?? null;
  if (typeof of !== "string") return undefined;
  if (of.startsWith("score.")) return sum.score[of.slice(6)]?.median ?? null;
  if (of.startsWith("with.")) return sum.with.find((w) => w.name === of.slice(5))?.delta ?? null;
  if (of.startsWith("had.")) return sum.with.find((w) => w.name === of.slice(4))?.share ?? 0;
  if (of.startsWith("stage.")) {
    const rest = of.slice(6);
    const whole = sum.stages.find((s) => s.name === rest);
    if (whole) return whole.share;
    const dot = rest.lastIndexOf(".");
    const st = dot > 0 ? sum.stages.find((s) => s.name === rest.slice(0, dot)) : null;
    return st ? (st.values[rest.slice(dot + 1)]?.median ?? null) : null;
  }
  return undefined;
}

/** Whether a number is inside a target's `min` and `max` (either may be left out). */
export const holds = (t, value) => value !== null && value !== undefined && (typeof t.min !== "number" || value >= t.min) && (typeof t.max !== "number" || value <= t.max);
