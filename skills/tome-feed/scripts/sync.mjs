// Fetching, for tome-feed: what is new in the sources, an article's text, a
// video's words, what an address is, and the file an article is saved as.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Comments, threadState } from "./comments.mjs";
import { get, pool, textOf } from "./net.mjs";
import { knownFeed, parseFeed, parseOpml, parsePage, plain, videoId } from "./parse.mjs";
import { atomicWrite, dayOf, Fail, hash, isFile, now, wordsOf } from "./store.mjs";
import { article } from "./vendor/extract.mjs";

/** A source's first sync takes what is this new (days), and at most this many. */
export const FIRST_DAYS = 3;
const FIRST_MAX = 30;
const TEXT = 1500;
/** Fewer words than this (characters) do not say what an item is: its page is read before it is judged. */
const THIN = 160;
const THIN_MAX = 60;
const SEEN_MAX = 2000;

/** Reads every source again and keeps what is new: {new, sources, errors: [{source, error}], thin}. */
export async function sync(feed, { days = FIRST_DAYS } = {}) {
  const { sources } = feed.config();
  const before = feed.data();
  const errors = [];
  const got = await pool(sources, 8, async (s) => {
    const st = before.sources[s.id] ?? {};
    try {
      const headers = { ...(st.etag ? { "if-none-match": st.etag } : {}), ...(st.modified ? { "if-modified-since": st.modified } : {}) };
      const r = await get(s.url, { headers });
      if (r.status === 304) return { s, same: true };
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const parsed = parseFeed(textOf(r), r.url);
      if (!parsed) throw new Error("what it answers is not a feed");
      return { s, items: parsed.items, etag: r.headers.etag ?? null, modified: r.headers["last-modified"] ?? null };
    } catch (e) {
      errors.push({ source: s.title, error: e.message });
      return { s, error: e.message };
    }
  });

  const fresh = [];
  feed.change((d) => {
    const at = now();
    for (const g of got) {
      const st = (d.sources[g.s.id] ??= { seen: null });
      st.at = at;
      st.error = g.error ?? null;
      if (!g.items) continue;
      st.etag = g.etag;
      st.modified = g.modified;
      st.latest = g.items[0]?.title?.slice(0, 200) || null;
      const first = !st.seen;
      const seen = new Set(st.seen ?? []);
      const news = g.items.filter((i) => !seen.has(hash(i.key)));
      const since = Date.now() - days * 86400000;
      const take = first ? news.filter((i, at) => (i.date ? Date.parse(i.date) >= since : at < 10)).slice(0, FIRST_MAX) : news;
      for (const i of take) {
        const words = plain(i.html);
        const it = { n: d.next++, source: g.s.id, key: hash(i.key), link: i.link, title: (i.title || words.slice(0, 120) || i.link || "").slice(0, 300), date: i.date, author: i.author, text: words.slice(0, TEXT), at, judge: null, opened: false, saved: null };
        if (words.length < THIN && it.link && !videoId(it.link)) it.thin = true;
        d.items.push(it);
        fresh.push({ n: it.n, html: words.length > TEXT ? i.html : null });
      }
      st.seen = [...new Set([...g.items.map((i) => hash(i.key)), ...seen])].slice(0, SEEN_MAX);
    }
    d.syncedAt = at;
  });
  // What the feed gave whole is kept: no page to ask later.
  for (const f of fresh) if (f.html) await fromHtml(feed, feed.item(f.n), f.html, "feed").catch(() => {});

  const thin = feed.data().items.filter((i) => i.thin && !i.judge && fresh.some((f) => f.n === i.n)).slice(0, THIN_MAX);
  await pool(thin, 6, async (it) => {
    const text = await fullText(feed, it.n, { ms: 10000 });
    if (text.markdown && !text.note) {
      const words = plain(text.markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1"));
      if (words.length > it.text.length) feed.changeItem(it.n, (x) => void Object.assign(x, { text: words.slice(0, TEXT), thin: words.length < THIN }));
    }
  });
  const left = feed.data().items.filter((i) => i.thin && !i.judge).length;
  feed.tidy(new Comments(feed).items());
  return { new: fresh.length, sources: sources.length, errors, thin: left };
}

async function fromHtml(feed, it, html, from) {
  const page = from === "feed" ? `<html><head><title></title></head><body><article>${html}</article></body></html>` : html;
  const a = await article(page, it.link ?? "https://feed.invalid/");
  // A saved article is opened in other apps too: nothing in it that loads a page or runs.
  a.markdown = a.markdown.replace(/<(iframe|script|style|object|embed|form)\b[^>]*>(?:[\s\S]*?<\/\1\s*>)?/gi, "").replace(/\n{3,}/g, "\n\n");
  if (!a.markdown.trim()) throw new Error("no article found on the page");
  return feed.putText(it.n, { title: a.title && from !== "feed" ? a.title : it.title, author: a.author || it.author, published: it.date ?? a.published, markdown: a.markdown, from, tr: {} });
}

/** An article's text: what was kept, else read from its page now. `note` says why there is only the feed's own words. */
export async function fullText(feed, n, { again = false, ms = 15000 } = {}) {
  const it = feed.item(n);
  const kept = feed.text(it.n);
  if (kept && !again && !kept.note) return kept;
  let note = "it has no address to read";
  if (it.link) {
    try {
      const video = videoId(it.link);
      if (video) {
        const markdown = await transcript(video);
        return feed.putText(it.n, { title: it.title, author: it.author, published: it.date, markdown, from: "transcript", tr: kept?.tr ?? {} });
      }
      const r = await get(it.link, { ms });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      if (/application\/pdf/i.test(r.headers["content-type"] ?? "")) throw new Error("it is a PDF");
      return await fromHtml(feed, it, textOf(r), "page");
    } catch (e) {
      note = e.message;
    }
  }
  return feed.putText(it.n, { title: it.title, author: it.author, published: it.date, markdown: it.text, from: "feed", note, tr: kept?.tr ?? {} });
}

/** A YouTube video's words, by yt-dlp when it is installed. */
async function transcript(id) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tome-feed-"));
  try {
    const args = ["--skip-download", "--write-subs", "--write-auto-subs", "--sub-langs", "en-orig,ja-orig,zh-Hans-orig,en,ja,zh-Hans", "--sub-format", "json3", "--socket-timeout", "10", "-o", path.join(dir, "v.%(ext)s"), "--", `https://www.youtube.com/watch?v=${id}`];
    await new Promise((resolve, reject) => {
      const p = spawn("yt-dlp", args, { stdio: "ignore" });
      const timer = setTimeout(() => p.kill(), 40000);
      p.on("error", () => reject(new Error("the video's words need yt-dlp, which is not installed")));
      p.on("close", () => (clearTimeout(timer), resolve()));
    });
    // The video's own language first; some languages may have been refused.
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json3")).sort((a, b) => Number(b.includes("-orig")) - Number(a.includes("-orig")));
    for (const f of files) {
      const { events = [] } = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      const out = [];
      let from = -Infinity;
      for (const e of events) {
        const words = (e.segs ?? []).map((s) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
        if (!words) continue;
        // A paragraph a minute, with its time.
        if (e.tStartMs - from >= 60000) {
          from = e.tStartMs;
          const s = Math.floor(from / 1000);
          out.push(`**${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}** ${words}`);
        } else out[out.length - 1] += ` ${words}`;
      }
      if (out.length) return out.join("\n\n");
    }
    throw new Error("YouTube gave no subtitles");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** A path that looks like one article's: a date, or a long name in dashes, or a folder of posts. */
const LIKE_ARTICLE = /\/(19|20)\d\d\/.*[^/]{4}|\/[^/]*[a-z0-9]+(-[a-z0-9]+){3,}[^/]*\/?$|\/(p|posts?|articles?|entry|abs)\/[^/]+/i;
const isUrl = (s) => /^https?:\/\//i.test(s);
/**
 * Adds what the person gave: a site or a feed is subscribed to, one article or video is kept in Saved, an OPML
 * file's feeds are all added. `as`: "feed" or "article" when it has to be that.
 */
export async function add(feed, word, { as = null, title = "" } = {}) {
  if (!isUrl(word)) {
    if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(word) && !isFile(word)) return add(feed, `https://${word}`, { as, title });
    const list = isFile(word) ? parseOpml(fs.readFileSync(word, "utf8")) : null;
    if (!list) throw new Fail("Invalid", `not a web address or an OPML file: ${word}`);
    const done = list.map((f) => feed.addSource(f));
    return { what: "opml", added: done.filter((d) => d.added).length, already: done.filter((d) => !d.added).length };
  }
  if (videoId(word)) {
    if (as === "feed") throw new Fail("Invalid", "that is one video: give the channel's address");
    return keepOne(feed, word, title);
  }
  const subscribe = async (url, name) => {
    const r = await get(url);
    const parsed = r.status === 200 ? parseFeed(textOf(r), r.url) : null;
    if (!parsed) throw new Fail("Invalid", `no feed there (HTTP ${r.status}): ${url}`);
    const kind = /youtube\.com\/feeds/.test(url) ? "youtube" : /github\.com\/.*releases\.atom/.test(url) ? "releases" : "feed";
    const { source, added } = feed.addSource({ url, title: title || parsed.title || name, site: parsed.site, kind });
    return { what: "source", added, source, items: parsed.items.length, latest: parsed.items[0]?.title ?? null };
  };
  if (as !== "article") {
    const known = knownFeed(word);
    if (known) return subscribe(known);
  }
  let r;
  try {
    r = await get(word);
  } catch (e) {
    throw new Fail("Invalid", `it could not be read: ${e.message}`);
  }
  const text = r.status === 200 ? textOf(r) : "";
  if (as !== "article" && parseFeed(text, r.url)) return subscribe(word);
  const page = parsePage(text, r.url);
  // A feed of the comments on a post is not the site's.
  const found = page.feeds.filter((f) => !/comments?\b/i.test(f.title + " " + new URL(f.url).pathname)).slice(0, 5);
  if (as === "article" || (as !== "feed" && r.status === 200 && (page.article || LIKE_ARTICLE.test(new URL(r.url).pathname)))) return { ...(await keepOne(feed, r.url, title || page.title)), feeds: found };
  if (found.length) return subscribe(found[0].url, page.title);
  // Some sites have a feed and do not name it, or refuse the page and not the feed.
  const base = new URL(r.url);
  const dir = base.pathname.replace(/\/+$/, "");
  const guesses = ["/feed", "/rss", "/feed.xml", "/rss.xml", "/atom.xml", "/index.xml"].map((g) => `${base.origin}${dir}${g}`);
  const tried = await pool(guesses, 3, async (url) => {
    try {
      const g = await get(url, { ms: 8000 });
      return g.status === 200 && parseFeed(textOf(g), g.url) ? url : null;
    } catch {
      return null;
    }
  });
  const guess = tried.find(Boolean);
  if (guess) return subscribe(guess, page.title);
  if (r.status !== 200) throw new Fail("Invalid", `it could not be read: HTTP ${r.status}`);
  throw new Fail("NoFeed", "no feed found there, so it cannot be followed yet; it can be kept as one article (--article)");
}

/** Keeps one address in Saved. */
async function keepOne(feed, link, title) {
  if (!title && videoId(link)) {
    try {
      const r = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`);
      title = String(JSON.parse(textOf(r)).title ?? "");
    } catch {
      // Its address is its title then.
    }
  }
  const n = feed.change((d) => {
    const there = d.items.find((i) => i.link === link);
    if (there) return there.n;
    const at = now();
    d.items.push({ n: d.next++, source: "", key: hash(link), link, title: title || link, date: null, author: "", text: "", at, judge: { v: "read", why: "", line: "", event: "", by: "user", at }, opened: false, saved: null });
    return d.next - 1;
  });
  const text = await fullText(feed, n);
  feed.changeItem(n, (i) => {
    if (i.source) return;
    if (!title && text.title) i.title = text.title.slice(0, 300);
    i.text = i.text || plain(text.markdown).slice(0, TEXT);
    i.date ??= text.published && Number.isFinite(Date.parse(text.published)) ? new Date(text.published).toISOString() : null;
  });
  return { what: "article", n, saved: (await save(feed, n)).file, ...(text.note ? { note: text.note } : {}) };
}

// ---- the saved articles ----

const quoted = (s) => JSON.stringify(String(s ?? ""));

function savedText(feed, it, text) {
  const { language, sources } = feed.config();
  const w = wordsOf(language);
  const tr = text.tr?.[language];
  const threads = new Comments(feed).threads.filter((t) => t.anchor?.item === it.n && !t.ask && threadState(t) !== "pending");
  const said = threads.map((t) => (t.anchor.quote ? `> ${t.anchor.quote.replace(/\n/g, "\n> ")}\n\n` : "") + t.messages.map((m) => `**${m.from === "agent" ? w.agent : w.you}**: ${m.text}`).join("\n\n"));
  return [
    "---",
    `title: ${quoted(tr?.title || text.title || it.title)}`,
    `url: ${quoted(it.link)}`,
    ...(it.source ? [`source: ${quoted(sources.find((s) => s.id === it.source)?.title ?? "")}`] : []),
    ...(text.author ? [`author: ${quoted(text.author)}`] : []),
    ...(it.date ? [`date: ${dayOf(it.date)}`] : []),
    `saved: ${dayOf(it.savedAt)}`,
    "---",
    "",
    ...(it.judge?.line ? [`> ${it.judge.line}`, ""] : []),
    (tr?.markdown ?? text.markdown).trim(),
    ...(tr ? ["", `## ${w.original}`, "", text.markdown.trim()] : []),
    ...(said.length ? ["", `## ${w.comments}`, "", said.join("\n\n---\n\n")] : []),
    "",
  ].join("\n");
}

/** Writes an article into the feed's `saved/`: {n, file}. Saved before: the file is written again, unless the person changed it. */
export async function save(feed, n) {
  const text = await fullText(feed, n);
  const it = feed.item(n);
  it.savedAt ??= now();
  const dir = path.join(feed.root, "saved");
  let file = it.saved && path.join(dir, it.saved);
  if (file && isFile(file) && hash(fs.readFileSync(file, "utf8")) !== it.savedRev) return { n: it.n, file, note: "the file was changed since: left as it is" };
  if (!file) {
    const title = (text.tr?.[feed.config().language]?.title || it.title || "article").replace(/[/\\:*?"<>|#^[\]\0-\x1f]/g, " ").replace(/\s+/g, " ").replace(/^[. ]+/, "").trim().slice(0, 80).trim() || "article";
    for (let i = 1; ; i++) {
      file = path.join(dir, `${title}${i > 1 ? ` ${i}` : ""}.md`);
      if (!fs.existsSync(file)) break;
    }
  }
  const out = savedText(feed, it, text);
  atomicWrite(file, out, 0o644);
  feed.changeItem(it.n, (x) => void Object.assign(x, { saved: path.basename(file), savedRev: hash(out), savedAt: it.savedAt }));
  return { n: it.n, file };
}
/** After something about a saved article changed (a reply, a translation): its file follows. */
export async function refreshSaved(feed, n) {
  const name = n && feed.data().items.find((i) => i.n === n)?.saved;
  // A file the person deleted stays deleted.
  if (name && isFile(path.join(feed.root, "saved", name))) await save(feed, n);
}
