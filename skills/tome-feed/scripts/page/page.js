// The page: `/` lists the opened feeds, `/d/<id>` shows one. What is shown is
// the hash: #today, #saved, #dropped, #rules, #sources, #item/<n>. The person
// reads, moves an item, keeps one, adds a source; what needs an agent (judge,
// translate, answer) is a comment to it, answered in the thread.
import { marked } from "./vendor/marked.esm.js";
import { ja, zh } from "./words.js";

// ---- embedded in an app ----
// `?embed=team`, or a host object an app put in before the page's scripts
// (`window.tomeHost`: `{embed, lang, theme, post(message)}`, docs/EMBED.md).
// Then the page is only the work: no top bar, the comments list only when the
// host asks, a small box beside what is pointed at, the host's colours and
// language; it tells the host what happens (`post`) and the host drives it
// (`window.tomeEmbed`). Without either, nothing below changes the page.
const host = window.tomeHost ?? null;
const EMBED = new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed);
/** Tells the host: `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `counts`, `serverLost`, `serverBack`. */
function tell(type, more = {}) {
  if (!EMBED || typeof host?.post !== "function") return;
  try {
    host.post({ type, ...more });
  } catch {
    // The host is gone: nobody to tell.
  }
}
/** The host's colours and fonts: CSS variables on the page and its scheme. */
function applyTheme(theme) {
  if (!EMBED || !theme) return;
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (k.startsWith("--")) style.setProperty(k, String(v));
  if (theme.scheme === "dark" || theme.scheme === "light") style.setProperty("color-scheme", theme.scheme);
}
if (EMBED) {
  document.documentElement.classList.add("embed");
  applyTheme(host?.theme);
}
/** The app draws the bar, the comments and the reasons itself (docs/EMBED.md, sections 9–12): it is told them. */
// Asked for only in a shell: a server that still runs from before this file has no such file.
const shell = EMBED && host?.shell ? (await import("/__tome/embed.js")).shellOf(host, tell) : { on: false, tell() {} };
const language = (EMBED && host?.lang) || navigator.language || "en";
const table = /^zh/i.test(language) ? zh : /^ja/i.test(language) ? ja : {};
document.documentElement.lang = language;
function t(text, values = {}) {
  return (table[text] ?? text).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");
}

// ---- small things ----

/** An element: h("div.a.b", {title, onclick, …}, ...children). */
function h(tag, props, ...children) {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className += ` ${v}`;
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
const root = document.getElementById("root");
const kbd = (k) => h("kbd", {}, k);
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = mac ? "⌘" : "Ctrl+";
const narrow = () => matchMedia("(max-width: 899px)").matches;
const clock = (iso) => new Date(iso).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });
const date = (iso) => new Date(iso).toLocaleDateString(language, { month: "short", day: "numeric" });
const dayName = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(language, { weekday: "short", month: "short", day: "numeric" });

const ID = /^\/d\/([0-9a-f]+)/.exec(location.pathname)?.[1] ?? null;
/** Embedded: the page's server stopped answering (told once), then answered again. */
let lost = false;
async function call(path, { method = "GET", body, query = {} } = {}) {
  const q = new URLSearchParams({ ...(ID ? { id: ID } : {}), ...query });
  let res;
  try {
    res = await fetch(`/api/${path}?${q}`, { method, headers: { "x-tome-feed": "1" }, body: body && JSON.stringify(body) });
  } catch (e) {
    if (EMBED && !lost) (lost = true), tell("serverLost");
    throw e;
  }
  if (lost) (lost = false), tell("serverBack");
  const v = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(v.detail ?? `HTTP ${res.status}`), { code: v.code });
  return v;
}
const act = (body) => call("act", { method: "POST", body });
/** Writes to the comments. What went to the agent's queue by it, the host is told. */
async function talk(body) {
  const went = EMBED ? sentBy(body) : [];
  await call("comments", { method: "POST", body });
  if (went.length) tell("commentsSent", { items: went.slice(0, 20) });
  await loadComments();
}

// ---- what is known ----

const S = {
  feed: null, rev: null, day: null, view: "today", n: null,
  article: null, original: false, list: [], sel: null,
  threads: [], titles: {}, listening: false,
  anchor: null, reply: {}, editing: null, side: false, toast: null, adding: null,
  active: null, loose: false, words: {},
};
const items = () => S.feed.items;
const known = (n) => items().find((i) => i.n === n) ?? S.feed.saved.find((i) => i.n === n);
const sourceOf = (it) => S.feed.sources.find((s) => s.id === it.source)?.title ?? "";
const reason = (why) => why.split(/[：:；;]/)[0].trim();
const stateOf = (th) => (th.messages.at(-1)?.from !== "user" ? "answered" : !th.sent ? "pending" : !th.taken ? "queued" : "taken");
/** The threads of words, not what a button asked for. */
const talks = () => S.threads.filter((x) => !x.resolved && !x.ask);
const asked = (ask, item) => S.threads.find((x) => x.ask === ask && !x.resolved && stateOf(x) !== "answered" && x.anchor?.item === item);

// ---- the regions ----

const top = h("header.top");
const rail = h("nav.rail");
const main = h("main");
const side = h("aside.side");
const toast = h("div.toast", { role: "status" });

const sico = (title) => {
  const w = title.trim().split(/[\s・·|—-]+/).filter(Boolean);
  const c = [...(w[0] ?? "?")];
  return h("span.sico", { "aria-hidden": "true" }, /^[a-z]/i.test(c[0]) && w[1] && /^[a-z]/i.test(w[1]) ? c[0].toUpperCase() + w[1][0].toUpperCase() : c[0].toUpperCase());
};
const go = (hash) => (location.hash = hash);

function drawTop() {
  const f = S.feed;
  const queued = S.threads.filter((x) => !x.resolved && stateOf(x) === "queued").length;
  top.replaceChildren(
    h("a.back", { href: "/", "aria-label": t("Feeds") }, "‹"),
    h("b.name", {}, f.title),
    h("button.sync", { title: t("Read the sources now"), disabled: S.syncing, onclick: syncNow }, S.syncing ? t("Reading the sources…") : f.syncedAt ? t("Read {time}", { time: clock(f.syncedAt) }) : t("Sources not read yet"), " ⟳"),
    h("span.grow"),
    h("span.agent-pill", { class: S.listening ? "on" : queued ? "queued" : "" }, h("span.dot"), S.listening ? t("Agent Online") : t("Agent Offline"), queued ? h("b", {}, t("{n} queued", { n: queued })) : null),
    h("button.wide", { onclick: () => (go("#sources"), setTimeout(() => main.querySelector(".addbox input")?.focus(), 50)) }, "+ ", t("Add a source")),
    h("button.talk", { "aria-expanded": String(S.side), onclick: () => openSide(!S.side) }, t("Comments"), talks().length ? h("b", {}, ` ${talks().length}`) : null),
  );
}

function drawRail() {
  const f = S.feed;
  const kept = items().filter((i) => i.judge.v !== "drop");
  const link = (view, label, n) => h("a.v", { href: `#${view}`, class: S.view === view ? "on" : "", "aria-current": S.view === view ? "page" : null }, h("span", {}, t(label)), n === null ? null : h("span.n", {}, n));
  const by = f.sources.map((s) => [s, kept.filter((i) => i.source === s.id).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  rail.replaceChildren(
    link("today", "Today", kept.length), link("saved", "Saved", f.saved.length), link("dropped", "Dropped", items().length - kept.length), link("rules", "Rules", null), link("sources", "Sources", f.sources.length),
    ...(by.length ? [h("h4", {}, t("Kept, by source")), ...by.map(([s, n]) => h("div.v.src", { title: s.title }, sico(s.title), h("span.name", {}, s.title), h("span.n", {}, n)))] : []),
  );
}

/** The tools of the selected item, or of every one where there is no pointer to hover with. */
function tools(it) {
  const b = (label, key, fn, cls = "") => h("button", { class: cls, onclick: (e) => (e.stopPropagation(), fn(it)) }, t(label), " ", kbd(key));
  return h("span.tools", {}, shell.on ? null : b("Open", "↵", open), it.judge?.v === "drop" ? b("Bring back", "B", bringBack) : null, it.saved ? h("span.did", {}, t("Saved ✓")) : b("Save", "S", save), it.judge && it.judge.v !== "drop" ? b("Not this", "X", notThis) : null, b("Ask", "C", askAbout));
}
/** In a shell why an item is here is in the right column: its title and where it is from, then what it says. */
function shellRow(it, { full, kid }) {
  const line = it.judge?.line;
  const pins = talks().filter((x) => x.anchor?.item === it.n).map(pinOf);
  return h("div.it", { class: `${full ? "full" : "one"} ${kid ? "kid" : ""} ${S.sel === it.n ? "sel" : ""} ${it.opened ? "seen" : ""} ${S.anchor?.item === it.n && S.view !== "item" ? "pinned" : ""}`, "data-n": it.n, onclick: () => open(it) },
    h("a.l", { href: `#item/${it.n}`, title: it.title, onclick: (e) => e.stopPropagation() }, full ? it.title : line || it.title),
    h("span.y", {}, sourceOf(it)),
    full && line ? h("span.o", {}, line) : null,
    pins.length ? h("span.pins", {}, pins) : null,
    tools(it),
  );
}
/** One item as a row: `full` has its own title under the line. */
function row(it, { full = false, kid = false } = {}) {
  if (shell.on) return shellRow(it, { full, kid });
  const talkOf = talks().filter((x) => x.anchor?.item === it.n);
  const title = it.judge?.line || it.title;
  return h("div.it", { class: `${full ? "full" : "one"} ${kid ? "kid" : ""} ${S.sel === it.n ? "sel" : ""} ${it.opened ? "seen" : ""} ${S.anchor?.item === it.n ? "pinned" : ""}`, "data-n": it.n, onclick: () => (S.sel === it.n || narrow() ? open(it) : select(it.n)), ondblclick: () => open(it) },
    sico(sourceOf(it) || it.title),
    h("a.l", { href: `#item/${it.n}`, title: it.title, onclick: (e) => e.stopPropagation() }, title),
    h("span.y", {}, it.judge?.why ?? "", ...talkOf.map((x) => h("span.pin", { class: stateOf(x) }, x.n))),
    full ? h("span.o", {}, [sourceOf(it), it.date ? date(it.date) : "", it.judge?.line ? it.title : ""].filter(Boolean).join(" · ")) : null,
    tools(it),
  );
}
/** The items in groups by event, each where its best item is; the rest alone. */
function byEvent(list, all) {
  const out = [];
  const done = new Set();
  for (const it of list) {
    const e = it.judge.event;
    const same = e ? list.filter((x) => x.judge.event === e) : [it];
    if (done.has(e) && e) continue;
    done.add(e);
    out.push(e && (same.length > 1 || all.filter((x) => x.judge.event === e).length > 1) ? { event: e, items: same, all: all.filter((x) => x.judge.event === e).length } : it);
  }
  return out;
}

const days = () => (S.feed.days.length > 1 ? h("select", { "aria-label": t("Today"), onchange: (e) => ((S.day = e.target.value), (S.rev = null), poll()) }, S.feed.days.map((d) => h("option", { value: d, selected: d === S.feed.day }, dayName(d)))) : null);
const heading = (title, ...rest) => h("div.day", {}, title, ...rest);
const empty = (text, ...more) => h("div.empty", {}, h("p", {}, text), ...more);

function judgeBar() {
  if (!S.feed.fresh) return null;
  const a = asked("judge");
  const old = a?.taken && Date.now() - Date.parse(a.taken) > 10 * 60000;
  const ask = () => talk({ op: "new", ask: "judge", anchor: { view: "today" }, text: "Judge the new items.", send: true });
  return h("div.judge", {}, h("b", {}, t("{n} new, not judged yet", { n: S.feed.fresh })), h("span.dim", {}, a ? (a.taken ? t("The agent is judging them") : t("Waiting for an agent to judge them")) : ""), h("span.grow"), !a || old ? h("button.primary", { onclick: ask }, a ? t("Ask again") : t("Judge them")) : null);
}

const VIEWS = {
  today() {
    const f = S.feed;
    const kept = items().filter((i) => i.judge.v !== "drop");
    // An event with one item worth reading is up there whole.
    const top = new Set(kept.filter((i) => i.judge.v === "read" && i.judge.event).map((i) => i.judge.event));
    const read = kept.filter((i) => i.judge.v === "read" || top.has(i.judge.event)).sort((a, b) => (a.judge.v === b.judge.v ? 0 : a.judge.v === "read" ? -1 : 1));
    const line = kept.filter((i) => !read.includes(i));
    const dropped = items().length - kept.length;
    const reasons = tally(items().filter((i) => i.judge.v === "drop")).slice(0, 4);
    const group = (g, full) => (g.event ? h("div.ev", {}, h("div.evh", {}, g.event, h("small", {}, t("{n} on this, {k} kept", { n: g.all, k: g.items.length }))), g.items.map((i) => row(i, { full: i.judge.v === "read", kid: true }))) : row(g, { full }));
    // What several wrote about comes first.
    const readG = byEvent(read, items()).sort((a, b) => (b.all ?? 0) - (a.all ?? 0));
    const lineG = byEvent(line, items());
    S.list = [...readG, ...lineG].flatMap((g) => (g.event ? g.items : [g])).map((i) => i.n);
    return [
      heading(h("h1", {}, f.day ? dayName(f.day) : t("Today")), shell.on ? null : h("span.cnt", {}, h("b", {}, t("{n} to read", { n: kept.filter((i) => i.judge.v === "read").length })), " · ", t("{n} in one line", { n: kept.filter((i) => i.judge.v === "line").length })), h("span.grow"), days()),
      judgeBar(),
      h("div.scroll", {},
        !f.sources.length ? empty(t("No sources yet. Add one to begin."), h("button.primary", { onclick: () => go("#sources") }, t("Add a source"))) : !kept.length ? empty(f.day ? t("Nothing was worth keeping this day.") : t("Nothing here yet.")) : null,
        read.length ? h("h2.gh", {}, t("Worth reading"), h("span.n", {}, kept.filter((i) => i.judge.v === "read").length)) : null, readG.map((g) => group(g, true)),
        line.length ? h("h2.gh", {}, t("One line is enough"), h("span.n", {}, kept.filter((i) => i.judge.v === "line").length)) : null, lineG.map((g) => group(g, false)),
      ),
      dropped ? h("a.dropbar", { href: "#dropped" }, h("b", {}, t("{n} dropped", { n: dropped })), h("span.why", {}, reasons.map(([r, n]) => `${r} ${n}`).join(" · ")), h("span.go", {}, t("See them"))) : null,
    ];
  },
  saved() {
    S.list = S.feed.saved.map((i) => i.n);
    return [heading(h("h1", {}, t("Saved")), h("span.cnt.mono", {}, `${S.feed.root.split("/").slice(-1)}/saved`)), h("div.scroll", {}, S.feed.saved.length ? S.feed.saved.map((i) => row(i, { full: true })) : empty(t("Nothing here yet.")))];
  },
  dropped() {
    const list = items().filter((i) => i.judge.v === "drop");
    const groups = tally(list).map(([r]) => [r, list.filter((i) => reason(i.judge.why) === r)]);
    S.list = groups.flatMap(([, g]) => g.map((i) => i.n));
    return [
      heading(h("h1", {}, t("Dropped")), h("span.cnt", {}, S.feed.day ? t("{n} on {day}, by the reason", { n: list.length, day: dayName(S.feed.day) }) : ""), h("span.grow"), days()),
      h("div.scroll", {}, groups.map(([r, g]) => [h("h2.gh", {}, r || "—", h("span.n", {}, g.length)), g.map((i) => row(i))]), list.length ? null : empty(t("Nothing here yet."))),
      h("div.dropbar", {}, t("Forgotten after 30 days, unless saved or talked about.")),
    ];
  },
  rules() {
    S.list = [];
    const bd = h("div.bd");
    bd.append(rendered(S.feed.rules));
    const has = /^\s*[-*\d]|^[^#\s]/m.test(S.feed.rules);
    return [
      heading(h("h1", {}, t("Rules")), h("span.cnt", {}, t("What you want to see, in your words. New items are judged by it."))),
      h("div.scroll.reader", {}, h("div.col", {}, bd, has ? null : h("p.dim", {}, t("No rules yet. Tell the agent what you want to see.")))),
      h("div.dropbar", {}, h("span.mono", {}, `${S.feed.root}/rules.md`), h("span.why", {}, t("Change it in the file, or tell the agent on the right."))),
    ];
  },
  sources() {
    S.list = [];
    const f = S.feed;
    const input = h("input", { type: "text", inputMode: "url", placeholder: t("A site, a blog, a channel, a repo, or one article"), "aria-label": t("Add a source"), value: S.adding?.url ?? "", disabled: S.adding?.busy, oninput: (e) => (S.adding = { url: e.target.value }), onkeydown: (e) => e.key === "Enter" && !e.isComposing && add(input.value) });
    const a = S.adding;
    return [
      heading(h("h1", {}, t("Sources")), h("span.cnt", {}, f.sources.length)),
      h("div.scroll", {},
        h("div.addbox", {}, h("div.in", {}, input, h("button.primary", { disabled: a?.busy, onclick: () => add(input.value) }, a?.busy ? t("Looking…") : t("Add"))), a?.said ? h("div.res", { class: a.bad ? "bad" : "" }, h("span", {}, a.said), a.keep ? h("button", { onclick: () => add(a.url, "article") }, t("Keep this page only")) : null) : null),
        f.sources.length ? h("div.sr.hd", {}, h("span"), h("span", {}, t("Source")), h("span", {}, t("Latest")), h("span", {}, t("Read · line · dropped, 7 days")), h("span")) : null,
        f.sources.map((s) => {
          const all = s.read + s.line + s.drop;
          const bar = (cls, n) => h(`i.${cls}`, { style: `width:${all ? (n / all) * 100 : 0}%` });
          return h("div.sr", { class: S.anchor?.source === s.id ? "pinned" : "", "data-s": s.id }, sico(s.title), h("a.name", { href: s.site || s.url, target: "_blank", rel: "noreferrer", title: s.url }, s.title, shell.on ? talks().filter((x) => x.anchor?.source === s.id).map(pinOf) : null), h("span.late", { class: s.error ? "bad" : "" }, s.error ?? s.latest ?? ""), h("span.mixs", {}, h("span.mix", {}, bar("r", s.read), bar("g", s.line), bar("x", s.drop)), h("span.mono", {}, `${s.read} · ${s.line} · ${s.drop}`)), h("span.acts", {}, h("button.link", { onclick: () => aim({ source: s.id }) }, t("Ask")), h("button.link", { onclick: (e) => unfollow(e.currentTarget, s) }, t("Unfollow"))));
        }),
      ),
    ];
  },
  item() {
    const a = S.article;
    const from = S.from ?? "today";
    const back = h("button.back", { onclick: () => go(`#${from}`) }, "‹ ", t({ today: "Today", saved: "Saved", dropped: "Dropped" }[from] ?? "Back"));
    if (!a || a.item?.n !== S.n) return [h("div.lhead", {}, back), h("div.scroll", {}, empty(a?.failed ? t("It could not be opened.") : t("Reading the article…"), a?.failed ? h("p.dim", {}, a.failed) : null))];
    const { item: it, text } = a;
    const lang = S.feed.language.slice(0, 2);
    const tr = Object.entries(text.tr ?? {}).find(([k]) => k.slice(0, 2) === lang)?.[1];
    const showTr = tr && !S.original;
    const at = S.list.indexOf(it.n);
    const want = asked("translate", it.n);
    const body = h("div.bd");
    body.append(rendered(showTr ? tr.markdown : text.markdown, it.link));
    for (const x of talks()) if (x.anchor?.item === it.n && x.anchor.quote) markQuote(body, x.anchor.quote, x);
    if (S.anchor?.item === it.n && S.anchor.quote) markQuote(body, S.anchor.quote, null);
    const other = !tr && langOf(text.markdown) !== lang;
    return [
      h("div.lhead", {}, back, at >= 0 ? h("span.dim.wide", {}, t("{i} of {n}", { i: at + 1, n: S.list.length })) : null, h("span.grow"),
        tr ? h("span.seg", {}, h("button", { class: showTr ? "" : "on", onclick: () => setOriginal(true) }, t("Original")), h("button", { class: showTr ? "on" : "", onclick: () => setOriginal(false) }, new Intl.DisplayNames([language], { type: "language" }).of(lang))) : null,
        other ? (want ? h("span.dim", {}, want.taken ? t("Translating…") : t("Waiting for an agent to translate")) : h("button", { onclick: translate }, t("Translate"), " ", kbd("T"))) : null,
        it.saved ? h("span.did", {}, t("Saved ✓")) : h("button", { onclick: () => save(it) }, t("Save"), " ", kbd("S")),
        it.judge?.v === "drop" ? h("button", { onclick: () => bringBack(it) }, t("Bring back"), " ", kbd("B")) : it.source ? h("button", { onclick: () => notThis(it) }, t("Not this"), " ", kbd("X")) : null,
        it.link ? h("a.btn", { href: it.link, target: "_blank", rel: "noreferrer" }, t("Original page"), " ↗") : null),
      h("div.scroll.reader", {}, h("article.col", {},
        h("div.meta", {}, a.source ? sico(a.source) : null, [a.source, text.author, it.date ? date(it.date) : null].filter(Boolean).join(" · ")),
        h("h1", {}, (showTr && tr.title) || text.title || it.title, shell.on ? talks().filter((x) => x.anchor?.item === it.n && !x.anchor.quote).map(pinOf) : null),
        it.judge?.why || it.judge?.line ? h("div.gist", {}, h("h4", {}, it.judge.v === "drop" ? t("Why it was dropped") : t("Why it is here")), h("p", {}, [it.judge.why, it.judge.line].filter(Boolean).join(" — "))) : null,
        text.note ? h("p.note", {}, t("Only the feed's own words: the page could not be read ({why}).", { why: text.note })) : text.from === "transcript" ? h("p.note", {}, t("From the video's subtitles.")) : null,
        body,
        at >= 0 && at + 1 < S.list.length ? h("button.next", { onclick: () => step(1) }, t("Next"), ": ", nameOf(S.list[at + 1]), " ", kbd("J")) : null)),
    ];
  },
};
function tally(list) {
  const m = new Map();
  for (const i of list) m.set(reason(i.judge.why), (m.get(reason(i.judge.why)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
const nameOf = (n) => known(n)?.judge?.line || known(n)?.title || "";
const langOf = (s) => {
  const x = s.replace(/```[\s\S]*?```|https?:\S+/g, "").slice(0, 6000);
  const n = (re) => (x.match(re) ?? []).length;
  const kana = n(/[\u3041-\u30ff]/g);
  const han = n(/[\u4e00-\u9fff]/g);
  return kana > x.length * 0.05 ? "ja" : han > x.length * 0.1 ? "zh" : "en";
};

// ---- an article's text, which others wrote ----

const TAGS = new Set("a abbr b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q s samp small span strong sub summary sup table tbody td tfoot th thead tr u ul var".split(" "));
const GONE = new Set("script style iframe object embed form input button textarea select svg math template noscript link meta base title video audio".split(" "));
/** Markdown as nodes: only tags that show text and pictures, and links to the web. */
function rendered(markdown, base) {
  const doc = new DOMParser().parseFromString(marked.parse(markdown ?? "", { async: false }), "text/html");
  const out = document.createDocumentFragment();
  const web = (v) => {
    try {
      const u = new URL(v, base ?? undefined);
      return /^https?:$/.test(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  };
  const copy = (from, to) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) to.append(n.data);
      if (n.nodeType !== 1) continue;
      const name = n.localName;
      if (GONE.has(name)) continue;
      if (!TAGS.has(name)) {
        copy(n, to);
        continue;
      }
      const el = document.createElement(name);
      if (name === "a") {
        const href = web(n.getAttribute("href") ?? "");
        if (href) Object.assign(el, { href, target: "_blank", rel: "noreferrer noopener" });
      }
      if (name === "img") {
        const src = web(n.getAttribute("src") ?? "");
        if (!src) continue;
        Object.assign(el, { src, alt: n.getAttribute("alt") ?? "", loading: "lazy", referrerPolicy: "no-referrer" });
      }
      for (const k of ["colspan", "rowspan"]) if (/^\d{1,2}$/.test(n.getAttribute(k) ?? "")) el.setAttribute(k, n.getAttribute(k));
      copy(n, el);
      to.append(el);
    }
  };
  copy(doc.body, out);
  return out;
}
/** Marks where a quote is: whitespace may differ from what was selected. */
function markQuote(body, quote, thread) {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const at = [];
  let all = "";
  for (let n; (n = walker.nextNode()); ) for (let i = 0; i < n.data.length; i++) if (/\S/.test(n.data[i])) (all += n.data[i]), at.push([n, i]);
  const want = quote.replace(/\s+/g, "");
  const from = want ? all.indexOf(want) : -1;
  if (from < 0) return;
  const parts = new Map();
  for (const [n, i] of at.slice(from, from + want.length)) parts.set(n, [parts.get(n)?.[0] ?? i, i + 1]);
  let last = null;
  for (const [n, [a, b]] of parts) {
    const r = document.createRange();
    r.setStart(n, a);
    r.setEnd(n, b);
    last = h("mark", { class: thread ? "cm" : "cm now" });
    r.surroundContents(last);
  }
  if (thread) last.after(shell.on ? pinOf(thread) : h("button.pin", { class: stateOf(thread), onclick: () => showThread(thread.id) }, thread.n));
}
/** In a shell: a comment's number, in the look of its state. */
function pinOf(x) {
  return h("button.pin", { class: `${shellState(x)} ${S.active === x.id ? "on" : ""}`, "data-pin": x.id, onclick: (e) => (e.preventDefault(), e.stopPropagation(), showThread(x.id)) }, x.n);
}

// ---- the comments ----

const box = h("textarea", { rows: 3, "aria-label": t("Ask, or say what to change…") });
box.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  if (e.metaKey || e.ctrlKey) (e.preventDefault(), post(true));
  else if (e.altKey) (e.preventDefault(), post(false));
});
function here() {
  if (S.anchor) return S.anchor;
  return S.view === "item" ? { item: S.n, quote: null } : { view: S.view };
}
const VIEW_NAMES = { today: "Everything of this day", saved: "The saved ones", dropped: "The dropped ones", rules: "The rules", sources: "The sources" };
function whereOf(a) {
  if (!a) return t("The whole feed");
  if (a.source) return S.feed.sources.find((s) => s.id === a.source)?.title ?? t("Sources");
  if (a.view) return t(VIEW_NAMES[a.view]);
  return S.view === "item" && S.n === a.item ? (a.heading ?? (a.quote ? t("The selected words") : t("The whole article"))) : S.titles[a.item] || nameOf(a.item) || `#${a.item}`;
}
async function post(send) {
  const text = box.value.trim();
  if (!text) return box.focus();
  try {
    await talk({ op: "new", anchor: here(), text, send });
    box.value = "";
    S.anchor = null;
    draw();
  } catch (e) {
    say(e.message);
  }
}
function aim(anchor) {
  if (EMBED) return point(anchor ?? here());
  S.anchor = anchor;
  S.side = true;
  draw();
  box.focus();
}
function openSide(on) {
  S.side = on;
  draw();
}
function showThread(id) {
  if (shell.on) return (S.active = id), (S.anchor ? letGo() : draw());
  openSide(true);
  const el = side.querySelector(`[data-t="${id}"]`);
  el?.scrollIntoView({ block: "center" });
  el?.classList.add("on");
}

function drawSide() {
  const mine = S.view === "item" ? talks().filter((x) => x.anchor?.item === S.n) : talks();
  const pending = talks().filter((x) => stateOf(x) === "pending");
  const LABEL = { pending: "Pending", queued: "Queued", taken: "Agent got it", answered: "Agent replied" };
  const focus = side.contains(document.activeElement) ? document.activeElement : null;
  const key = focus?.dataset.key;
  const at = key ? [focus.selectionStart, focus.selectionEnd] : null;
  const wasBox = focus === box ? [box.selectionStart, box.selectionEnd] : null;
  const scroll = side.scrollTop;
  const small = (label, fn) => h("button.link", { onclick: () => Promise.resolve(fn()).catch((e) => say(e.message)) }, t(label));
  const thread = (x) => {
    const st = stateOf(x);
    const area = (k, value, done) => h("textarea", { rows: 2, "data-key": k, value, "aria-label": t("Reply"), placeholder: t("Reply"), oninput: (e) => (S.reply[k] = e.target.value), onkeydown: (e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.isComposing && (e.preventDefault(), done(e.target.value)) });
    const send = async (text) => {
      if (!text.trim()) return;
      await talk({ op: "say", id: x.id, text, send: true });
      delete S.reply[x.id];
      drawSide();
    };
    const edit = async (text) => {
      await talk({ op: "edit", id: x.id, text });
      delete S.reply[`e${x.id}`];
      S.editing = null;
      drawSide();
    };
    const editing = S.editing === x.id && st === "pending";
    return h("section.thread", { class: st, "data-t": x.id },
      h("div.thread-head", {}, h("span.pin", { class: st }, x.n), x.anchor?.item && !(S.view === "item" && S.n === x.anchor.item) ? h("a.where", { href: `#item/${x.anchor.item}` }, whereOf(x.anchor)) : h("span.where", {}, whereOf(x.anchor)), h("span.chip", { class: st }, t(LABEL[st]))),
      x.anchor?.quote ? h("blockquote", {}, x.anchor.quote) : null,
      x.messages.map((m, i) => (editing && i === x.messages.length - 1 ? null : h("div.message", { class: m.from }, h("i", {}, m.from === "agent" ? t("Agent") : t("You"), " · ", clock(m.at)), m.text))),
      editing ? h("div.composer", {}, area(`e${x.id}`, S.reply[`e${x.id}`] ?? x.messages.at(-1).text, edit)) : st === "answered" ? h("div.composer", {}, area(x.id, S.reply[x.id] ?? "", send)) : null,
      h("div.acts", {},
        editing ? [small("Save", () => edit(S.reply[`e${x.id}`] ?? x.messages.at(-1).text)), small("Cancel", () => ((S.editing = null), drawSide()))] : null,
        !editing && st === "pending" ? [small("Send this one", () => talk({ op: "send", id: x.id })), small("Edit", () => ((S.editing = x.id), drawSide())), small("Delete", () => talk({ op: "drop", id: x.id }))] : null,
        st === "queued" ? small("Withdraw", () => talk({ op: "unsend", id: x.id })) : null,
        st === "answered" ? small("Send", () => send(S.reply[x.id] ?? "")) : null,
        h("span.grow"), st !== "pending" ? small("Resolve", () => talk({ op: "resolve", id: x.id })) : null),
    );
  };
  const a = here();
  box.placeholder = a.quote || a.item ? t("What do you want to know about it?") : t("Ask, or say what to change…");
  side.replaceChildren(
    h("div.side-head", {}, h("h2", {}, t("Comments")), h("span.grow"), pending.length ? h("button.primary", { onclick: () => talk({ op: "send-all" }) }, t("Send all"), ` ${pending.length} `, kbd(`⇧${MOD}↵`)) : null, h("button.link.close", { onclick: () => openSide(false) }, t("Close"))),
    h("div.composer.new", {}, h("div.to", {}, h("span.chip.at", {}, whereOf(a)), S.anchor ? h("button.link", { title: t("Drop the selection"), "aria-label": t("Drop the selection"), onclick: () => ((S.anchor = null), draw()) }, "×") : null), a.quote ? h("blockquote", {}, a.quote) : null, box,
      h("div.actions", {}, h("button", { onclick: () => post(false) }, t("Add to pending"), " ", kbd("⌥↵")), h("button.primary", { onclick: () => post(true) }, t("Send"), " ", kbd(`${MOD}↵`))),
      S.listening ? null : h("p.off", {}, t("No agent is listening. What you send waits in line for the next one."))),
    ...(mine.length ? [...mine].reverse().map(thread) : [h("p.none", {}, S.view === "item" ? t("No comments yet. Select some text to ask about it.") : t("No comments yet."))]),
  );
  side.scrollTop = scroll;
  if (wasBox) (box.focus(), box.setSelectionRange(...wasBox));
  if (key) {
    const el = side.querySelector(`[data-key="${key}"]`);
    if (el) (el.focus(), el.setSelectionRange(...at));
  }
}

// ---- what the person does ----

function say(text, ...buttons) {
  clearTimeout(S.toast);
  toast.replaceChildren(h("span", {}, text), ...buttons.map(([label, fn]) => h("button", { onclick: () => (toast.classList.remove("on"), fn()) }, t(label))));
  toast.classList.add("on");
  S.toast = setTimeout(() => toast.classList.remove("on"), buttons.length ? 8000 : 4000);
}
const tried = (fn) => async (...a) => {
  try {
    return await fn(...a);
  } catch (e) {
    say(e.message);
  }
};
const open = (it) => go(`#item/${it.n}`);
const move = async (it, v) => {
  const was = it.judge?.v;
  const next = S.list[S.list.indexOf(it.n) + 1] ?? S.list[S.list.indexOf(it.n) - 1] ?? null;
  await act({ op: "verdict", n: it.n, v });
  if (S.sel === it.n && S.view !== "item") S.sel = next;
  await reload();
  return was;
};
const notThis = tried(async (it) => {
  const was = await move(it, "drop");
  if (S.view === "item") go(`#${S.from ?? "today"}`);
  say(t("Moved to Dropped."), ["Undo", tried(() => move(it, was ?? "read"))], ["Say why", () => aim({ item: it.n })]);
});
const bringBack = tried(async (it) => {
  await move(it, "read");
  say(t("Brought back to Today."), ["Undo", tried(() => move(it, "drop"))], ["Say why", () => aim({ item: it.n })]);
});
const save = tried(async (it) => {
  const r = await act({ op: "save", n: it.n });
  await reload();
  say(t("Saved to {file}", { file: r.file.split("/").slice(-3).join("/") }));
});
const askAbout = (it) => aim({ item: it.n });
const translate = tried(() => talk({ op: "new", ask: "translate", anchor: { item: S.n }, text: "Translate this article into the feed's language.", send: true }).then(draw));
const syncNow = tried(async () => {
  S.syncing = true;
  drawTop();
  try {
    const r = await act({ op: "sync" });
    if (r.error) throw new Error(r.error);
    if (r.errors.length) say(r.errors.map((e) => `${e.source}: ${e.error}`).join(" · "));
  } finally {
    await reload();
  }
});
async function add(url, as) {
  if (!url.trim() || S.adding?.busy) return;
  S.adding = { url, busy: true };
  drawMain();
  try {
    const r = await act({ op: "add", url: url.trim(), as });
    S.adding = { url: "", said: r.what === "article" ? t("One article, kept in Saved.") : t(r.added ? "Following {title}." : "Already followed: {title}.", { title: r.source.title }) };
  } catch (e) {
    S.adding = { url, bad: true, keep: e.code === "NoFeed", said: e.code === "NoFeed" ? t("No feed found there, so it cannot be followed yet.") : e.message };
  }
  await reload();
  main.querySelector(".addbox input")?.focus();
}
const unfollow = tried(async (button, s) => {
  if (!button.dataset.sure) {
    button.dataset.sure = "1";
    button.textContent = t("Unfollow it?");
    return;
  }
  await act({ op: "remove", source: s.id });
  await reload();
});
function setOriginal(on) {
  S.original = on;
  if (EMBED) letGo();
  S.anchor = null;
  draw();
}
function select(n) {
  S.sel = n;
  for (const el of main.querySelectorAll(".it")) el.classList.toggle("sel", Number(el.dataset.n) === n);
  main.querySelector(".it.sel")?.scrollIntoView({ block: "nearest" });
}
function step(by) {
  if (!S.list.length) return;
  const at = S.list.indexOf(S.view === "item" ? S.n : S.sel);
  const n = S.list[Math.max(0, Math.min(S.list.length - 1, at < 0 ? 0 : at + by))];
  S.sel = n;
  if (S.view === "item" || split()) go(`#item/${n}`);
  else select(n);
}

document.addEventListener("keydown", (e) => {
  if (!S.feed) return;
  if (e.key === "Enter" && e.shiftKey && (e.metaKey || e.ctrlKey)) return e.preventDefault(), void talk({ op: "send-all" });
  const typing = /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName);
  if (e.key === "Escape") {
    if (typing) return e.target.blur();
    if (S.anchor) return EMBED ? letGo() : ((S.anchor = null), draw());
    if (S.active) return (S.active = null), draw();
    if (S.view === "item" && !split()) return go(`#${S.from ?? "today"}`);
    return tell("escapeUnhandled");
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const it = S.view === "item" ? S.article?.item : known(S.sel);
  const k = e.key.toLowerCase();
  const keys = {
    j: () => step(1), k: () => step(-1), arrowdown: S.view === "item" ? null : () => step(1), arrowup: S.view === "item" ? null : () => step(-1),
    enter: it && S.view !== "item" && !e.target.closest("button, a") ? () => open(it) : null,
    s: it && !it.saved ? () => save(it) : null,
    x: it?.judge && it.judge.v !== "drop" ? () => notThis(it) : null,
    b: it?.judge?.v === "drop" ? () => bringBack(it) : null,
    t: S.view === "item" ? () => { const b = S.article?.text; if (b?.tr && Object.keys(b.tr).length) setOriginal(!S.original); else if (b && !asked("translate", S.n) && langOf(b.markdown) !== S.feed.language.slice(0, 2)) translate(); } : null,
    c: () => (takeSelection() ? null : aim(S.view !== "item" && it ? { item: it.n } : null)),
  };
  if (keys[k]) (e.preventDefault(), keys[k]());
});

// Selected words of the article: a button beside them asks about them.
const float = h("button.float", { hidden: true, onmousedown: (e) => e.preventDefault(), onclick: () => takeSelection() }, t("Ask"), " ", kbd("C"));
function selected() {
  const s = getSelection();
  const bd = main.querySelector("article .bd");
  if (S.view !== "item" || !bd || !s || s.isCollapsed || !bd.contains(s.anchorNode) || !bd.contains(s.focusNode)) return null;
  const quote = s.toString().trim();
  if (!quote) return null;
  const r = s.getRangeAt(0);
  return { quote, heading: headingAt(bd, r.startContainer), rect: r.getBoundingClientRect() };
}
const headingAt = (bd, node) => [...bd.querySelectorAll("h1,h2,h3,h4")].filter((x) => x.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING || x.contains(node)).at(-1)?.textContent ?? null;
function takeSelection() {
  const s = selected();
  if (!s) return false;
  getSelection().removeAllRanges();
  float.hidden = true;
  aim({ item: S.n, quote: s.quote, heading: s.heading });
  return true;
}
document.addEventListener("selectionchange", () => {
  const s = selected();
  float.hidden = !s;
  if (s) Object.assign(float.style, { left: `${Math.min(innerWidth - 90, Math.max(8, s.rect.left))}px`, top: `${Math.min(innerHeight - 44, s.rect.bottom + 6)}px` });
});

// ---- embedded: pointing at a place, and the box beside it ----

/** A click on the article points at the paragraph; words selected with a mouse are taken at once (by touch: the button). */
if (EMBED) {
  main.addEventListener("click", (e) => {
    if (getSelection()?.isCollapsed === false || e.target.closest("a, button, summary")) return;
    if (e.target.closest("article h1") && !e.target.closest(".bd")) return point({ item: S.n, quote: null });
    const bd = e.target.closest("article .bd");
    const block = e.target.closest("li, tr, p, pre, blockquote, figure, h1, h2, h3, h4, h5, h6");
    if (!bd || !block || !bd.contains(block)) return;
    const copy = block.cloneNode(true);
    copy.querySelectorAll(".pin").forEach((x) => x.remove());
    const quote = copy.textContent.trim();
    if (quote) point({ item: S.n, quote, heading: headingAt(bd, block) });
  });
  document.addEventListener("pointerup", (e) => e.pointerType === "mouse" && !bubble.contains(e.target) && setTimeout(takeSelection, 0));
}
const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const UP_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const bubble = h("div.bubble", { hidden: true });
const cut = (s, n) => {
  const one = String(s ?? "").replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};
const placeKey = (a) => JSON.stringify([a.item ?? 0, a.quote ?? "", a.source ?? "", a.view ?? ""]);
const titleOf = (n) => S.titles[n] || nameOf(n) || (S.article?.item?.n === n ? S.article.item.title : "") || `#${n}`;
/** A place in words: which article (or list), and where in it. */
function placeOf(a) {
  if (!a) return { board: "", where: "" };
  if (a.source) return { board: t("Sources"), where: cut(S.feed.sources.find((s) => s.id === a.source)?.title, 40) };
  if (a.view) return { board: "", where: t(VIEW_NAMES[a.view]) };
  return { board: cut(titleOf(a.item), 32), where: a.quote ? `“${cut(a.quote, 28)}”` : t("The whole article") };
}
const itemOf = (a, text) => ({ board: placeOf(a).board || S.feed.title, where: placeOf(a).where || t("The whole feed"), text: String(text).slice(0, 2000) });
/** What a write to the comments sends to the agent, as the host shows it. */
function sentBy(b) {
  const said = (x) => itemOf(x.anchor, b.op === "say" ? b.text : x.messages.at(-1).text);
  if (b.op === "new") return b.send ? [itemOf(b.anchor, b.ask === "judge" ? t("Judge them") : b.ask === "translate" ? t("Translate") : b.text)] : [];
  if (b.op === "send-all") return S.threads.filter((x) => !x.resolved && stateOf(x) === "pending").map(said);
  return b.op === "send" || (b.op === "say" && b.send) ? S.threads.filter((x) => x.id === b.id).map(said) : [];
}
/** Points at a place: its box opens; on a phone in a shell the reply box is the one. */
function point(anchor) {
  if (S.anchor && placeKey(S.anchor) !== placeKey(anchor)) keepWords(S.anchor);
  Object.assign(S, { anchor, active: null, loose: false });
  draw();
  if (!bubble.hidden) bubble.querySelector("textarea").focus();
  else tell("compose");
}
/** Lets go of the place. What was typed stays with it (in a shell: as a pending comment). */
function letGo() {
  const a = S.anchor;
  if (!a) return;
  S.anchor = null;
  keepWords(a);
  draw();
}
async function keepWords(a) {
  const key = placeKey(a);
  const text = (S.words[key] ?? "").trim();
  if (!shell.on || !text) return;
  delete S.words[key];
  try {
    await talk({ op: "new", anchor: a, text, send: false });
  } catch (e) {
    S.words[key] = text;
    say(e.message);
  }
}
async function sendBox(send) {
  const a = S.anchor;
  const key = placeKey(a);
  const text = (S.words[key] ?? "").trim();
  if (!text) return bubble.querySelector("textarea").focus();
  delete S.words[key];
  S.anchor = null;
  draw();
  try {
    await talk({ op: "new", anchor: a, text, send });
  } catch (e) {
    // Not saved: the box comes back with what was written.
    S.words[key] = text;
    point(a);
    say(e.message);
  }
}
const grow = (area) => ((area.style.height = "auto"), (area.style.height = `${Math.min(area.scrollHeight, 120)}px`));
let bubbleTold = false;
function drawBox() {
  if (!EMBED) return;
  const a = shell.on && innerWidth < 700 ? null : S.anchor;
  if (Boolean(a) !== bubbleTold) tell("bubble", { open: (bubbleTold = Boolean(a)) });
  bubble.hidden = !a;
  if (!a) return void (delete bubble.dataset.key, bubble.replaceChildren());
  const key = placeKey(a);
  if (bubble.dataset.key !== key) {
    bubble.dataset.key = key;
    const name = a.quote || a.view ? placeOf(a).where : a.source ? placeOf(a).where : placeOf(a).board;
    const icon = (cls, label, svg, fn) => h(`button.${cls}`, { type: "button", title: label, "aria-label": label, innerHTML: svg, onclick: fn });
    bubble.replaceChildren(h("form.pin-form", { onsubmit: (e) => e.preventDefault() },
      h("label", { title: cut(a.quote ?? name, 300) }, name),
      h("textarea", { rows: 1, value: S.words[key] ?? "", placeholder: t("Ask, or say what to change…"), "aria-label": name,
        oninput: (e) => ((S.words[key] = e.target.value), grow(e.target)),
        onkeydown: (e) => {
          if (e.isComposing || e.keyCode === 229 || e.metaKey && e.shiftKey || e.ctrlKey && e.shiftKey) return;
          if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), e.stopPropagation(), sendBox(!e.altKey));
          if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), letGo());
        } }),
      icon("x", t("Close"), X_ICON, letGo),
      shell.on ? h("button.keep", { type: "button", onclick: () => sendBox(false) }, t("Add to pending"), " ", kbd(mac ? "⌥↵" : "Alt+↵")) : null,
      icon("up", t("Send"), UP_ICON, () => sendBox(true))));
  }
  grow(bubble.querySelector("textarea"));
  placeBox();
}
/** Under the place; over it when there is no room; at the edge when it is scrolled away. */
function placeBox() {
  const a = S.anchor;
  if (bubble.hidden || !a) return;
  const marks = main.querySelectorAll("mark.now");
  const el = marks[marks.length - 1] ?? (a.source ? main.querySelector(".sr.pinned") : a.item ? main.querySelector(S.view === "item" && S.n === a.item ? "article h1" : `.it[data-n="${a.item}"]`) : null) ?? main.querySelector(".day, .lhead");
  const at = el?.getBoundingClientRect();
  const left = (marks[0]?.closest("li, tr, p, pre, blockquote, figure, h1, h2, h3, h4, h5, h6") ?? el)?.getBoundingClientRect().left ?? 16;
  const [w, tall] = [bubble.offsetWidth, bubble.offsetHeight];
  let top = (at?.bottom ?? 0) + 6;
  if (top + tall > innerHeight - 8) top = Math.min((at?.top ?? 0) - tall - 6, innerHeight - tall - 8);
  bubble.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
  bubble.style.top = `${Math.max(8, top)}px`;
}
if (EMBED) {
  addEventListener("scroll", placeBox, { capture: true, passive: true });
  addEventListener("resize", () => S.feed && draw());
}

// Embedded: the host hears `ready` once the work is drawn (or after a few seconds), with what to do here.
let toldReady = false;
function sayReady() {
  if (!EMBED || toldReady) return;
  toldReady = true;
  let said = false;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  const go = () => {
    if (!said) (said = true), tell("ready", { hint: t("Open an article, then click a paragraph or select words to ask about them.") });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}
if (EMBED) setTimeout(sayReady, 4000);
let counted = "";
function tellCounts() {
  const open = talks().length;
  const pending = talks().filter((x) => stateOf(x) === "pending").length;
  if (counted === `${pending}/${open}`) return;
  counted = `${pending}/${open}`;
  tell("counts", { pending, open });
}

// ---- in a shell: what it is told, and what it asks for (docs/EMBED.md, sections 10 and 11) ----

const LISTS = ["today", "saved", "dropped"];
/** In a shell, wide enough: the list and the article side by side. */
const split = () => shell.on && innerWidth >= 760;
/** One of the shell's six states. */
const shellState = (x) => shell.threads([x], { nameOf: () => ({}) }).items[0]?.state;
/** What the person means now: what is pointed at, else the article that is open (until they let go of it). */
const meant = () => S.anchor ?? (S.view === "item" && !S.loose ? { item: S.n, quote: null } : null);

/** The rules as lines, under the headings they are written under. */
function ruleLines() {
  const out = [{ title: "", lines: [] }];
  for (const raw of S.feed.rules.split("\n")) {
    const head = /^\s*#+\s+(.*)/.exec(raw);
    const text = raw.replace(/^\s*([-*+]|\d+[.)])\s+/, "").replace(/\*\*|`/g, "").trim();
    if (head) out.push({ title: head[1].trim(), lines: [] });
    else if (text) out.at(-1).lines.push(text);
  }
  return out.filter((g) => g.lines.length);
}
const MORE = "More of these";
const LESS = "Not this kind";
function shellSelected() {
  const f = S.feed;
  const a = meant();
  const field = (label, value) => ({ type: "field", label, value: String(value) });
  const button = (id, label, more = {}) => ({ type: "button", id, label, ...more });
  const sections = [];
  const n = a?.item ?? (S.view === "item" ? S.n : null);
  const it = n ? (known(n) ?? (S.article?.item?.n === n ? S.article.item : null)) : null;
  if (it) {
    const j = it.judge;
    const wait = (text) => talks().some((x) => x.anchor?.item === it.n && x.messages[0].text === t(text) && stateOf(x) !== "answered");
    const title = t("The agent proposes the changed rule, and writes it once you agree.");
    sections.push({
      title: !j ? t("The whole article") : j.v === "drop" ? t("Why it was dropped") : t("Why it is here"),
      items: [
        ...[j?.why].filter(Boolean).map((text) => ({ type: "text", text })),
        ...(j?.by === "user" ? [{ type: "text", text: t("You moved it here."), tone: "dim" }] : []),
        ...[j?.line].filter(Boolean).map((text) => ({ type: "text", text, tone: "dim" })),
        ...(sourceOf(it) ? [field(t("Source"), sourceOf(it))] : []),
        ...(it.date ? [field(t("Date"), date(it.date))] : []),
        ...(j ? [button("more", t(MORE), { title, disabled: wait(MORE) }), button("less", t(LESS), { title, disabled: wait(LESS) })] : []),
      ],
    });
    const same = j?.event ? items().filter((x) => x.judge.event === j.event && x.n !== it.n) : [];
    if (same.length) sections.push({ title: j.event, note: String(same.length), items: [{ type: "list", id: "item", items: same.map((x) => ({ id: String(x.n), label: x.judge.line || x.title, note: x.judge.v === "drop" ? t("Dropped") : sourceOf(x) })) }] });
  } else if (a?.source) {
    const s = f.sources.find((x) => x.id === a.source);
    if (s) sections.push({ title: s.title, items: [...(s.error ? [{ type: "text", text: s.error, tone: "bad" }] : []), { ...field(t("Address"), s.url), mono: true }, ...(s.latest ? [field(t("Latest"), s.latest)] : []), field(t("7 days"), `${s.read} · ${s.line} · ${s.drop}`)] });
  } else if (S.view === "today") {
    const kept = items().filter((i) => i.judge.v !== "drop");
    const by = f.sources.map((s) => [s, kept.filter((i) => i.source === s.id).length]).filter(([, k]) => k).sort((x, y) => y[1] - x[1]);
    if (by.length) sections.push({ title: t("Kept, by source"), note: String(kept.length), items: [{ type: "list", id: "source", items: by.map(([s, k]) => ({ id: s.id, label: s.title, note: String(k) })) }] });
  }
  const rules = ruleLines();
  const count = rules.reduce((k, g) => k + g.lines.length, 0);
  sections.push({
    title: t("Your rules"),
    note: count ? String(count) : "",
    items: count ? rules.flatMap((g, i) => [...(g.title ? [{ type: "text", text: g.title, tone: "dim" }] : []), { type: "list", id: `rule:${i}`, items: g.lines.map((label, k) => ({ id: String(k), label })) }]) : [{ type: "text", text: t("No rules yet. Tell the agent what you want to see."), tone: "dim" }],
  });
  const p = placeOf(a);
  return { name: !a ? "" : a.item && !a.quote ? p.board : p.where, board: a?.quote ? p.board : "", sections };
}

/** What the person has seen: until when, and the rules as they were. The first time, all of it. */
const SEEN = `tome-feed:seen:${ID}`;
function seenUntil() {
  if (S.seen) return S.seen;
  try {
    S.seen = JSON.parse(localStorage.getItem(SEEN));
  } catch {
    // Not kept: as the first time.
  }
  return S.seen?.at ? S.seen : markSeen();
}
function markSeen() {
  S.seen = { at: new Date().toISOString(), rules: S.feed.rules };
  try {
    localStorage.setItem(SEEN, JSON.stringify(S.seen));
  } catch {
    // Kept for as long as the page is open.
  }
  return S.seen;
}
/** What the agent did since: the rules it changed, the items it judged worth keeping, how many it dropped. */
function shellChanges() {
  const seen = seenUntil();
  const look = (id) => [{ type: "button", id, label: t("Look at it"), look: true }];
  const news = items().filter((i) => i.judge.by === "agent" && i.judge.at > seen.at);
  const kept = news.filter((i) => i.judge.v !== "drop").sort((a, b) => (a.judge.v === b.judge.v ? 0 : a.judge.v === "read" ? -1 : 1));
  const dropped = news.filter((i) => i.judge.v === "drop");
  const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const [was, now] = [lines(seen.rules ?? ""), lines(S.feed.rules)];
  const [before, after] = [was.filter((x) => !now.includes(x)).join("\n"), now.filter((x) => !was.includes(x)).join("\n")];
  const out = [
    ...(before || after ? [{ id: "rules", title: t("Rules"), before, after, actions: look("look:rules") }] : []),
    ...kept.map((i) => ({ id: String(i.n), title: i.judge.line || i.title, where: [i.judge.v === "read" ? t("Worth reading") : t("One line is enough"), sourceOf(i)].filter(Boolean).join(" · "), at: i.judge.at, actions: look(`look:item/${i.n}`) })),
    ...(dropped.length ? [{ id: "dropped", title: t("{n} dropped", { n: dropped.length }), at: dropped[0].judge.at, actions: look("look:dropped") }] : []),
  ];
  return { items: out, ...(out.length ? { clear: { type: "button", id: "seen", label: t("Mark all as seen") } } : {}) };
}

let shellDue = 0;
function tellShell() {
  if (!shell.on || shellDue || !S.feed) return;
  shellDue = setTimeout(() => {
    shellDue = 0;
    const f = S.feed;
    const read = items().filter((i) => i.judge.v === "read").length;
    shell.tell("work", { kind: "feed", title: f.title, path: f.root });
    shell.tell("views", { items: Object.entries({ today: "Today", saved: "Saved", dropped: "Dropped", rules: "Rules", sources: "Sources" }).map(([id, label]) => ({ id, label: t(label) })), now: S.view === "item" ? listOf() : S.view });
    shell.tell("tools", { items: [
      ...(items().length ? [{ type: "text", text: t("{n} items → {k} to read", { n: items().length, k: read }) }] : []),
      ...(f.sources.length ? [{ type: "button", id: "sync", label: S.syncing ? t("Reading the sources…") : f.syncedAt ? t("Read {time}", { time: clock(f.syncedAt) }) + " ⟳" : t("Read the sources now"), title: t("Read the sources now"), disabled: Boolean(S.syncing) }] : []),
    ] });
    shell.tell("selected", shellSelected());
    shell.tell("threads", shell.threads(talks(), { active: S.active, listening: S.listening, nameOf: placeOf }));
    shell.tell("changes", shellChanges());
  }, 30);
}
/** Goes to a view or an article, and waits until it is drawn. */
async function goTo(hash) {
  if (location.hash !== hash) {
    const gone = new Promise((done) => addEventListener("hashchange", done, { once: true }));
    location.hash = hash;
    await gone;
  }
  await S.routing;
}
function flash(el) {
  el?.scrollIntoView({ block: "center" });
  el?.animate([{ backgroundColor: "var(--sel-wash)" }, { backgroundColor: "transparent" }], { duration: 2000, easing: "ease-in" });
}
const shellAsks = {
  setView: (id) => VIEWS[id] && id !== "item" && goTo(`#${id}`),
  act: tried(async (name, value) => {
    const key = String(name);
    if (key === "sync") return syncNow();
    if (key === "item") return goTo(`#item/${Number(value)}`);
    if (key.startsWith("look:")) return goTo(`#${key.slice(5)}`);
    if (key === "seen") return markSeen(), tellShell();
    if (key === "source") return await goTo("#sources"), flash(main.querySelector(`.sr[data-s="${CSS.escape(String(value))}"]`));
    if (key.startsWith("rule:")) {
      const text = ruleLines()[Number(key.slice(5))]?.lines[Number(value)] ?? "";
      const flat = (s) => s.replace(/[\s*_`]+/g, "");
      await goTo("#rules");
      return flash([...main.querySelectorAll(".bd li, .bd p")].find((x) => text && flat(x.textContent).includes(flat(text).slice(0, 60))));
    }
    const n = meant()?.item ?? S.n;
    if ((key === "more" || key === "less") && n) await talk({ op: "new", anchor: { item: n, quote: null }, text: t(key === "more" ? MORE : LESS), send: true });
  }),
  say: async (text, { send = true } = {}) => {
    const a = meant();
    try {
      await talk({ op: "new", anchor: a, text, send });
    } catch (e) {
      say(e.message);
      return false;
    }
    // The place is done with, unless words of its own are still in its box.
    if (S.anchor && S.anchor === a && !(S.words[placeKey(a)] ?? "").trim()) letGo();
    return true;
  },
  thread: async (id, op, text) => {
    const x = S.threads.find((y) => y.id === id);
    if (!x) return false;
    if (op === "show") {
      const a = x.anchor;
      if (a) await goTo(a.item ? `#item/${a.item}` : a.source ? "#sources" : `#${a.view}`);
      S.active = id;
      draw();
      const pin = () => main.querySelector(`:is(article, .sr) [data-pin="${id}"]`);
      // Said of the words of the other language: that text, then.
      if (a?.quote && !pin() && Object.keys(S.article?.text?.tr ?? {}).length) {
        S.original = !S.original;
        draw();
        if (!pin()) (S.original = !S.original), draw();
      }
      return void pin()?.scrollIntoView({ block: "center" });
    }
    const body = { reply: { op: "say", text, send: true }, edit: { op, text }, resolve: { op }, send: { op }, unsend: { op }, drop: { op } }[op];
    if (!body) return false;
    try {
      await talk({ ...body, id });
      return true;
    } catch (e) {
      say(e.message);
      return false;
    }
  },
  unpoint: () => {
    if (S.anchor) letGo();
    else S.loose = true;
    S.active = null;
    draw();
  },
};
const drive = {
  setTheme: applyTheme,
  closeBubble: letGo,
  sendAll: () => void talk({ op: "send-all" }).catch((e) => say(e.message)),
  showPanel: (on) => S.feed && openSide(on ?? !S.side),
  ...(shell.on ? shellAsks : {}),
};
if (EMBED) window.tomeEmbed = drive;

// ---- drawing and following ----

/** The list an open article is from. */
const listOf = () => (LISTS.includes(S.from) ? S.from : "today");
/** In a shell: the list, and beside it the article. Each keeps where it was scrolled to. */
function drawSplit() {
  const list = S.view === "item" ? listOf() : S.view;
  const pane = (name, of, content) => {
    const was = main.querySelector(`:scope > .${name}`);
    const top = was?.dataset.of === of ? (was.querySelector(".scroll")?.scrollTop ?? 0) : 0;
    return [h(`section.${name}`, { "data-of": of }, content), top];
  };
  const left = pane("lst", list, VIEWS[list]());
  const right = pane("art", location.hash, S.view === "item" ? VIEWS.item() : h("div.scroll", {}, S.list.length ? empty(t("Choose an item to read it here.")) : null));
  main.replaceChildren(left[0], right[0]);
  for (const [el, top] of [left, right]) if (el.querySelector(".scroll")) el.querySelector(".scroll").scrollTop = top;
  delete main.dataset.of;
  if (S.view === "item" && S.shown !== S.n) main.querySelector(".it.sel")?.scrollIntoView({ block: "nearest" });
  S.shown = S.view === "item" ? S.n : null;
}
function drawMain() {
  const two = split() && (S.view === "item" || LISTS.includes(S.view));
  main.classList.toggle("split", two);
  if (two) return drawSplit();
  const scroller = main.querySelector(".scroll");
  const keep = main.dataset.of === location.hash ? scroller?.scrollTop : 0;
  const typing = document.activeElement?.closest?.(".addbox") ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  main.replaceChildren(...VIEWS[S.view]().filter(Boolean));
  main.dataset.of = location.hash;
  const now = main.querySelector(".scroll");
  if (now) now.scrollTop = keep || (S.back?.[location.hash] ?? 0);
  if (typing) {
    const i = main.querySelector(".addbox input");
    i?.focus();
    i?.setSelectionRange(...typing);
  }
}
function draw() {
  document.title = `${S.feed.title}`;
  root.classList.toggle("side-on", S.side);
  drawTop();
  drawRail();
  drawMain();
  drawSide();
  if (!EMBED) return;
  drawBox();
  tellCounts();
  tellShell();
}
async function loadComments() {
  const c = await call("comments");
  const was = JSON.stringify([S.threads, S.listening]);
  Object.assign(S, c);
  if (S.active && !talks().some((x) => x.id === S.active)) S.active = null;
  if (S.feed && was !== JSON.stringify([c.threads, c.listening])) draw();
}
async function poll() {
  const f = await call("feed", { query: { ...(S.rev ? { rev: S.rev } : {}), ...(S.day ? { day: S.day } : {}) } });
  if (f.rev === S.rev) return false;
  Object.assign(S, { feed: f, rev: f.rev, syncing: f.syncing });
  if (S.view === "item") await loadArticle(true);
  draw();
  return true;
}
const reload = () => ((S.rev = null), poll());
async function loadArticle(quiet = false) {
  const n = S.n;
  if (!quiet) (S.article = null), (S.original = false);
  try {
    const a = await call("item", { query: { n } });
    if (S.n === n) S.article = a;
  } catch (e) {
    if (S.n === n && !quiet) S.article = { failed: e.message };
  }
}
async function route() {
  const [view, n] = location.hash.slice(1).split("/");
  S.back ??= {};
  const scroller = main.querySelector(".scroll");
  if (scroller && main.dataset.of) S.back[main.dataset.of] = scroller.scrollTop;
  if (EMBED && S.anchor) keepWords(S.anchor);
  Object.assign(S, { anchor: null, active: null, loose: false });
  if (view === "item" && /^\d+$/.test(n ?? "")) {
    if (S.view !== "item") S.from = S.view;
    Object.assign(S, { view: "item", n: Number(n), sel: Number(n) });
    delete S.back[location.hash];
    const loading = loadArticle();
    draw();
    await loading;
    draw();
  } else {
    S.view = VIEWS[view] && view !== "item" ? view : "today";
    S.n = null;
    draw();
  }
}

async function list() {
  const { feeds } = await call("feeds");
  document.title = t("Feeds");
  sayReady();
  if (EMBED) document.addEventListener("keydown", (e) => e.key === "Escape" && !e.isComposing && tell("escapeUnhandled"));
  root.replaceChildren(h("div.list", {}, h("h1", {}, t("Feeds")), feeds.length ? feeds.map((f) => h("a.list-row", { href: `/d/${f.id}${shell.on ? "?shell=1" : ""}`, target: shell.on ? "_top" : null }, h("b", {}, f.title), h("span.dim", {}, t("{n} sources", { n: f.sources }), " · ", f.root))) : h("p.dim", {}, t("No feed is open. An agent makes one with the tome-feed skill."))));
}
async function start() {
  if (!ID) return list();
  try {
    S.view = "today";
    S.side = !narrow() && !EMBED;
    root.replaceChildren(h("div.app", {}, top, rail, main, side), toast, float, ...(EMBED ? [bubble] : []));
    await loadComments();
    await poll();
  } catch (e) {
    sayReady();
    return root.replaceChildren(h("div.center", {}, h("p", {}, e.code === "NotFound" ? t("This feed is not open any more.") : e.message), h("a", { href: "/", target: EMBED ? "_top" : null }, t("Feeds"))));
  }
  addEventListener("hashchange", () => (S.routing = route()));
  await (S.routing = route());
  sayReady();
  // Opened: what is new since last time is read, and given to an agent to judge.
  act({ op: "sync", auto: true }).then((r) => r.started && reload()).catch(() => {});
  for (;;) {
    await new Promise((r) => setTimeout(r, document.hidden ? 8000 : 1500));
    // Embedded and out of sight: nothing is asked for until it is shown again.
    if (EMBED && document.hidden) await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
    try {
      await poll();
      await loadComments();
      // An agent that has been quiet for long shows so without anything new.
      tellShell();
    } catch {
      // The page's process was replaced or stopped: asked again.
    }
  }
}
start();
