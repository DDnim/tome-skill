// What was counted: the kept result of a bot's runs (`runs/<scene>-<bot>.json`) or of the
// game's targets (`runs/targets.json`), with what it was before beside it, and the targets
// game.json names drawn where they apply: green when they hold, red when they do not.
import { BOARD, el, esc, forwardKeys, pickables, readText, STALE, t } from "/b/board.mjs";
import { holds, measure } from "/lib/tally.mjs";
import { rowsOf } from "/lib/run.mjs";

const pct = (v) => (typeof v === "number" ? `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%` : "–");
const num = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : "–");
const signed = (v, unit = "") => (typeof v === "number" ? `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v * 10) / 10)}${unit}` : "");
const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
/** A target's band as words: "45–60%", "≥ 90%", "≤ 14". */
function band(tg, show) {
  const [lo, hi] = [typeof tg.min === "number", typeof tg.max === "number"];
  return lo && hi ? `${show(tg.min)}–${show(tg.max)}` : lo ? `≥ ${show(tg.min)}` : hi ? `≤ ${show(tg.max)}` : "";
}
/** A share as a bar from 0 to 1, with the share before as a thin line and a target's band behind it. */
function shareBar(v, was, tg) {
  const left = (x) => `${Math.max(0, Math.min(1, x)) * 100}%`;
  const ok = tg ? holds(tg, v) : null;
  return (
    `<div class="bar${ok === true ? " ok" : ok === false ? " off" : ""}">` +
    (tg ? `<i class="band" style="left:${left(tg.min ?? 0)};right:${100 - Math.min(1, tg.max ?? 1) * 100}%"></i>` : "") +
    `<i class="fill" style="width:${left(v ?? 0)}"></i>` +
    (typeof was === "number" ? `<i class="was" style="left:${left(was)}"></i>` : "") +
    `</div>`
  );
}
/** A difference in points as a bar about the middle; ±5 is the quiet band. */
function deltaBar(v, was, span = 25) {
  const half = (x) => (Math.max(-span, Math.min(span, x)) / span) * 50;
  const w = Math.abs(half(v ?? 0));
  return (
    `<div class="bar mid"><i class="band" style="left:${50 - half(5)}%;right:${50 - half(5)}%"></i>` +
    `<i class="fill ${v < 0 ? "neg" : "pos"}" style="left:${v < 0 ? 50 - w : 50}%;width:${w}%"></i>` +
    (typeof was === "number" ? `<i class="was" style="left:${50 + half(was)}%"></i>` : "") +
    `<i class="zero"></i></div>`
  );
}

export async function sim({ root, game, arg }) {
  forwardKeys();
  let r = null;
  try {
    r = JSON.parse(await readText(arg));
  } catch (e) {
    root.innerHTML = `<div class="sheet-board"><h2>${esc(arg)}</h2><p class="dim">${esc(t("No result here."))} ${esc(e.message)}</p></div>`;
    return;
  }
  // A stage or a thing a run had is named by its key (`student`, `smoke`); when a row of the
  // game's data has that key and a `name`, the name is shown with it.
  const called = new Map();
  for (const rel of game.data) {
    try {
      for (const [key, row] of rowsOf(await readText(rel)) ?? []) if (typeof row.name === "string" && row.name !== key) called.set(key, row.name);
    } catch {
      // A data file that can not be read names nothing.
    }
  }
  const nameOf = (key) => {
    const parts = String(key).split("+");
    return parts.some((k) => called.has(k)) ? `${esc(parts.map((k) => called.get(k) ?? k).join(" + "))} <span class="dim small">${esc(key)}</span>` : esc(key);
  };
  const box = el(`<div class="sheet-board sim"></div>`);
  root.replaceChildren(box);
  const picks = pickables(box, { board: BOARD, kind: "sim" });
  const mark = (node, key, what) => picks.mark(node, { key, row: key, place: { file: arg, what } });
  const b = r.before ?? null;
  const head = (title, sub) =>
    box.append(el(`<div><h2>${esc(title)}</h2><div class="sub">${esc(sub)}${r.at ? ` · ${esc(t("counted"))} ${esc(when(r.at))}` : ""}</div>${STALE ? `<div class="stale">${esc(t("Counted before the game's last change: count it again."))}</div>` : ""}</div>`));

  if (r.tome === "targets") {
    head(t("Targets"), arg);
    const was = new Map((b?.targets ?? []).map((x) => [x.name, x]));
    const tb = el(`<table class="data targets"><thead><tr><th></th><th>${esc(t("target"))}</th><th>${esc(t("what is measured"))}</th><th>${esc(t("wanted"))}</th><th>${esc(t("now"))}</th><th>${esc(t("was"))}</th></tr></thead><tbody></tbody></table>`);
    for (const x of r.targets ?? []) {
      const share = x.of === "won" || /^stage\.[^.]+$/.test(x.of ?? "");
      const show = share ? pct : num;
      const old = was.get(x.name);
      const tr = el(
        `<tr class="${x.ok ? "ok" : "off"}"><td class="mark">${x.ok ? "✓" : "✗"}</td><td>${esc(x.name)}<div class="dim small">${esc([x.scene, x.bot, x.seeds ? `${x.seeds} ${t("runs")}` : ""].filter(Boolean).join(" · "))}</div></td>` +
          `<td class="mono">${esc(x.of ?? "")}</td><td class="num">${esc(x.problem ? "" : band(x, show))}</td><td class="num now">${esc(x.problem ?? show(x.value))}</td><td class="num dim">${old && typeof old.value === "number" && old.value !== x.value ? esc(show(old.value)) : ""}</td></tr>`,
      );
      mark(tr, `target:${x.name}`, `target ${x.name}: ${x.problem ?? `${show(x.value)} (wanted ${band(x, show)})`}`);
      tb.querySelector("tbody").append(tr);
    }
    box.append(tb);
    return picks.pins();
  }

  const scene = game.scenes.find((s) => s.name === r.scene);
  head(`${scene?.title ?? r.scene} · ${r.bot}`, `${arg} · ${r.runs ?? r.seeds} ${t("runs")}${Object.keys(r.opts ?? {}).length ? ` · ${JSON.stringify(r.opts)}` : ""}`);
  // The targets of game.json about this scene and this bot: each is drawn on the row it measures.
  const sum = { ...r, stages: r.stages ?? [], with: r.with ?? [], score: r.score ?? {} };
  const targets = game.targets.filter((x) => x.bot === r.bot && (x.scene ?? game.scenes[0]?.name) === r.scene && measure(sum, x.of) !== undefined);
  const targetOf = (of) => targets.find((x) => x.of === of) ?? null;
  const verdict = (tg, value, show) => (tg ? `<span class="verdict ${holds(tg, value) ? "ok" : "off"}">${esc(t("target"))} ${esc(band(tg, show))}</span>` : "");

  const wonT = targetOf("won");
  const top = el(
    `<div class="headline"><div class="big">${esc(pct(r.share))}</div><div class="what">${esc(t("of the runs were won"))}${b ? ` <span class="dim">· ${esc(t("was"))} ${esc(pct(b.share))} (${esc(signed((r.share - b.share) * 100, " pt"))})</span>` : ""} ${verdict(wonT, r.share, pct)}` +
      `${shareBar(r.share, b?.share, wonT)}</div></div>`,
  );
  mark(top, "won", `won ${pct(r.share)} of ${r.runs ?? r.seeds} runs`);
  box.append(top);

  if (sum.stages.length) {
    const keys = [...new Set(sum.stages.flatMap((s) => Object.keys(s.values ?? {})))].slice(0, 4);
    const was = new Map((b?.stages ?? []).map((s) => [s.name, s]));
    box.append(el(`<h3>${esc(t("Stage by stage"))}</h3>`));
    const tb = el(
      `<table class="data wide"><thead><tr><th></th><th>${esc(t("got there"))}</th><th colspan="2">${esc(t("passed it"))}</th><th>${esc(t("ended here"))}</th>${keys.map((k) => `<th>${esc(k)} <span class="dim">${esc(t("after"))}</span></th>`).join("")}</tr></thead><tbody></tbody></table>`,
    );
    for (const s of sum.stages) {
      const tg = targetOf(`stage.${s.name}`);
      const old = was.get(s.name);
      const tr = el(
        `<tr><td class="key">${nameOf(s.name)}</td><td class="num">${s.reached}</td><td class="num">${esc(pct(s.share))}${old && old.share !== s.share ? `<div class="dim small">${esc(signed((s.share - old.share) * 100, " pt"))}</div>` : ""}</td>` +
          `<td class="barcell">${shareBar(s.share, old?.share, tg)}${verdict(tg, s.share, pct)}</td><td class="num">${s.ended ? `${s.ended} <span class="dim">(${esc(pct(s.ended / (r.runs ?? r.seeds)))})</span>` : ""}</td>` +
          keys.map((k) => (s.values?.[k] ? `<td class="num">${esc(num(s.values[k].median))} <span class="dim">${esc(num(s.values[k].q1))}–${esc(num(s.values[k].q3))}</span></td>` : "<td></td>")).join("") +
          `</tr>`,
      );
      mark(tr, `stage:${s.name}`, `stage ${s.name}: ${pct(s.share)} passed of ${s.reached} that got there, ${s.ended} ended here`);
      tb.querySelector("tbody").append(tr);
    }
    box.append(tb);
  }

  const ends = Object.entries(r.ends ?? {});
  if (ends.length) {
    const total = ends.reduce((n, [, v]) => n + v, 0) || 1;
    box.append(el(`<h3>${esc(t("How the runs ended"))}</h3>`));
    const tb = el(`<table class="data wide"><tbody></tbody></table>`);
    for (const [why, n] of ends.slice(0, 12)) {
      const old = b?.ends?.[why];
      const tr = el(`<tr><td class="key">${esc(why)}</td><td class="num">${n}</td><td class="num">${esc(pct(n / total))}</td><td class="barcell">${shareBar(n / total, typeof old === "number" ? old / (b.runs ?? b.seeds ?? total) : undefined, null)}</td></tr>`);
      mark(tr, `end:${why}`, `ended "${why}": ${n} of ${total} runs`);
      tb.querySelector("tbody").append(tr);
    }
    box.append(tb);
  }

  if (sum.with.length) {
    const was = new Map((b?.with ?? []).map((w) => [w.name, w]));
    box.append(el(`<h3>${esc(t("What the runs had, and what it did to winning"))}</h3>`));
    const tb = el(
      `<table class="data wide"><thead><tr><th></th><th>${esc(t("runs with it"))}</th><th>${esc(t("won with"))}</th><th>${esc(t("won without"))}</th><th colspan="2">${esc(t("difference"))} <span class="dim">(±5 ${esc(t("is quiet"))})</span></th></tr></thead><tbody></tbody></table>`,
    );
    const all = r.runs ?? r.seeds;
    for (const w of sum.with) {
      const tg = targetOf(`with.${w.name}`);
      const had = targetOf(`had.${w.name}`);
      const old = was.get(w.name);
      // A difference between a handful of runs and the rest says nothing: it is not drawn.
      const few = typeof w.runs === "number" && Math.min(w.runs, all - w.runs) < 30;
      const tr = el(
        `<tr><td class="key">${nameOf(w.name)}</td><td class="num">${esc(pct(w.share))}${old && old.share !== w.share && typeof old.share === "number" ? `<div class="dim small">${esc(t("was"))} ${esc(pct(old.share))}</div>` : ""}${had ? `<div>${verdict(had, w.share, pct)}</div>` : ""}</td><td class="num">${esc(pct(w.won_with))}</td><td class="num">${esc(pct(w.won_without))}</td>` +
          (few
            ? `<td class="num dim">${esc(signed(w.delta))}</td><td class="barcell"><span class="dim small">${esc(t("too few runs to tell"))}</span>${verdict(tg, w.delta, num)}</td></tr>`
            : `<td class="num ${Math.abs(w.delta ?? 0) > 5 ? "loud" : ""}">${esc(signed(w.delta))}${old && old.delta !== w.delta && typeof old.delta === "number" ? `<div class="dim small">${esc(t("was"))} ${esc(signed(old.delta))}</div>` : ""}</td><td class="barcell">${deltaBar(w.delta, old?.delta)}${verdict(tg, w.delta, num)}</td></tr>`),
      );
      mark(tr, `with:${w.name}`, `${w.name}: in ${pct(w.share)} of runs, won ${pct(w.won_with)} with it and ${pct(w.won_without)} without (${signed(w.delta)} points)`);
      tb.querySelector("tbody").append(tr);
    }
    box.append(tb);
  }

  const scores = Object.entries(sum.score).filter(([, v]) => v);
  if (scores.length || r.seconds) {
    box.append(el(`<h3>${esc(t("Numbers of a run"))}</h3>`));
    const tb = el(`<table class="data"><thead><tr><th></th><th>${esc(t("middle"))}</th><th>${esc(t("middle half"))}</th><th>${esc(t("least to most"))}</th><th></th></tr></thead><tbody></tbody></table>`);
    const row = (name, v, of, old) => {
      const tg = targetOf(of);
      const tr = el(
        `<tr><td class="key">${esc(name)}</td><td class="num">${esc(num(v.median))}${old && old.median !== v.median ? `<div class="dim small">${esc(t("was"))} ${esc(num(old.median))}</div>` : ""}</td><td class="num">${esc(num(v.q1 ?? v.min))}–${esc(num(v.q3 ?? v.max))}</td><td class="num dim">${esc(num(v.min))}–${esc(num(v.max))}</td><td>${verdict(tg, v.median, num)}</td></tr>`,
      );
      mark(tr, `score:${name}`, `${name}: median ${num(v.median)} (${num(v.min)} to ${num(v.max)})`);
      tb.querySelector("tbody").append(tr);
    };
    if (r.seconds) row(t("seconds"), r.seconds, "seconds", b?.seconds);
    for (const [name, v] of scores) row(name, v, `score.${name}`, b?.score?.[name]);
    box.append(tb);
  }
  picks.pins();
}
