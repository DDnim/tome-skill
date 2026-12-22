// The page: `/` lists the opened feeds, `/d/<id>` shows one. What is shown is
// the hash: #today, #saved, #dropped, #rules, #sources, #item/<n>. The person
// reads, moves an item, keeps one, adds a source; what needs an agent (judge,
// translate, answer) is a comment to it, answered in the thread.
import { marked } from "./vendor/marked.esm.js";
import { ja, zh } from "./words.js";

const language = navigator.language || "en";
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
async function call(path, { method = "GET", body, query = {} } = {}) {
  const q = new URLSearchParams({ ...(ID ? { id: ID } : {}), ...query });
  const res = await fetch(`/api/${path}?${q}`, { method, headers: { "x-tome-feed": "1" }, body: body && JSON.stringify(body) });
  const v = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(v.detail ?? `HTTP ${res.status}`), { code: v.code });
  return v;
}
const act = (body) => call("act", { method: "POST", body });
const talk = (body) => call("comments", { method: "POST", body }).then(loadComments);

// ---- what is known ----

const S = {
  feed: null, rev: null, day: null, view: "today", n: null,
  article: null, original: false, list: [], sel: null,
  threads: [], titles: {}, listening: false,
  anchor: null, reply: {}, editing: null, side: false, toast: null, adding: null,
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
  return h("span.tools", {}, b("Open", "↵", open), it.judge?.v === "drop" ? b("Bring back", "B", bringBack) : null, it.saved ? h("span.did", {}, t("Saved ✓")) : b("Save", "S", save), it.judge && it.judge.v !== "drop" ? b("Not this", "X", notThis) : null, b("Ask", "C", askAbout));
}
/** One item as a row: `full` has its own title under the line. */
function row(it, { full = false, kid = false } = {}) {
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
      heading(h("h1", {}, f.day ? dayName(f.day) : t("Today")), h("span.cnt", {}, h("b", {}, t("{n} to read", { n: kept.filter((i) => i.judge.v === "read").length })), " · ", t("{n} in one line", { n: kept.filter((i) => i.judge.v === "line").length })), h("span.grow"), days()),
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
          return h("div.sr", { class: S.anchor?.source === s.id ? "pinned" : "" }, sico(s.title), h("a.name", { href: s.site || s.url, target: "_blank", rel: "noreferrer", title: s.url }, s.title), h("span.late", { class: s.error ? "bad" : "" }, s.error ?? s.latest ?? ""), h("span.mixs", {}, h("span.mix", {}, bar("r", s.read), bar("g", s.line), bar("x", s.drop)), h("span.mono", {}, `${s.read} · ${s.line} · ${s.drop}`)), h("span.acts", {}, h("button.link", { onclick: () => aim({ source: s.id }) }, t("Ask")), h("button.link", { onclick: (e) => unfollow(e.currentTarget, s) }, t("Unfollow"))));
        }),
      ),
    ];
  },
  item() {
    const a = S.article;
    const from = S.from ?? "today";
    const back = h("button", { onclick: () => go(`#${from}`) }, "‹ ", t({ today: "Today", saved: "Saved", dropped: "Dropped" }[from] ?? "Back"));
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
        h("h1", {}, (showTr && tr.title) || text.title || it.title),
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
  if (thread) last.after(h("button.pin", { class: stateOf(thread), onclick: () => showThread(thread.id) }, thread.n));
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
  if (S.view === "item") go(`#item/${n}`);
  else select(n);
}

document.addEventListener("keydown", (e) => {
  if (!S.feed) return;
  if (e.key === "Enter" && e.shiftKey && (e.metaKey || e.ctrlKey)) return e.preventDefault(), void talk({ op: "send-all" });
  const typing = /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName);
  if (e.key === "Escape") {
    if (typing) return e.target.blur();
    if (S.anchor) return (S.anchor = null), draw();
    if (S.view === "item") return go(`#${S.from ?? "today"}`);
    return;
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
  const heads = [...bd.querySelectorAll("h1,h2,h3,h4")].filter((x) => x.compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING || x.contains(r.startContainer));
  return { quote, heading: heads.at(-1)?.textContent ?? null, rect: r.getBoundingClientRect() };
}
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

// ---- drawing and following ----

function drawMain() {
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
}
async function loadComments() {
  const c = await call("comments");
  const was = JSON.stringify([S.threads, S.listening]);
  Object.assign(S, c);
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
  S.anchor = null;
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
  root.replaceChildren(h("div.list", {}, h("h1", {}, t("Feeds")), feeds.length ? feeds.map((f) => h("a.list-row", { href: `/d/${f.id}` }, h("b", {}, f.title), h("span.dim", {}, t("{n} sources", { n: f.sources }), " · ", f.root))) : h("p.dim", {}, t("No feed is open. An agent makes one with the tome-feed skill."))));
}
async function start() {
  if (!ID) return list();
  try {
    S.view = "today";
    S.side = !narrow();
    root.replaceChildren(h("div.app", {}, top, rail, main, side), toast, float);
    await loadComments();
    await poll();
  } catch (e) {
    return root.replaceChildren(h("div.center", {}, h("p", {}, e.code === "NotFound" ? t("This feed is not open any more.") : e.message), h("a", { href: "/" }, t("Feeds"))));
  }
  await route();
  addEventListener("hashchange", route);
  // Opened: what is new since last time is read, and given to an agent to judge.
  act({ op: "sync", auto: true }).then((r) => r.started && reload()).catch(() => {});
  for (;;) {
    await new Promise((r) => setTimeout(r, document.hidden ? 8000 : 1500));
    try {
      await poll();
      await loadComments();
    } catch {
      // The page's process was replaced or stopped: asked again.
    }
  }
}
start();
