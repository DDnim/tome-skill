// Reading feeds (RSS 0.9x–2.0, RDF, Atom, JSON Feed), subscription lists
// (OPML), and what a web page says about its feeds, for tome-feed.

import { html as parseHtml, xml as parseXml } from "./vendor/extract.mjs";

const local = (name) => name.replace(/^.*:/, "").toLowerCase();
const tags = (node) => (node.children ?? []).filter((c) => c.attribs);
function* walk(node) {
  for (const c of tags(node)) {
    yield c;
    yield* walk(c);
  }
}
const rawText = (node) => (node.children ?? []).map((c) => (c.children ? rawText(c) : (c.data ?? ""))).join("");
const oneLine = (s) => s.replace(/\s+/g, " ").trim();

const SILENT = new Set(["script", "style", "noscript", "svg", "template", "head"]);
/** The words of a piece of HTML, in one line. */
export function plain(source) {
  const out = [];
  const go = (n) => {
    if (n.data !== undefined && !n.children) return void (n.type === "text" && out.push(n.data));
    if (SILENT.has(n.name)) return;
    for (const c of n.children ?? []) go(c);
    out.push(" ");
  };
  go(parseHtml(source));
  return oneLine(out.join(""));
}

function when(s) {
  const at = Date.parse(oneLine(s ?? ""));
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
}
function web(href, base) {
  if (!href.trim()) return null; // not the feed's own address
  try {
    const u = new URL(href.trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** A feed: {title, site, items: [{key, link, title, date, author, html}]}, or null when the text is none. */
export function parseFeed(text, base) {
  if (/^\s*\{/.test(text)) return jsonFeed(text, base);
  if (!/<(rss|feed|rdf:RDF|RDF|channel)[\s>]/i.test(text.slice(0, 4000))) return null;
  const doc = parseXml(text);
  const top = tags(doc).find((c) => ["rss", "feed", "rdf"].includes(local(c.name)));
  if (!top) return null;
  const atom = local(top.name) === "feed";
  const channel = atom ? top : (tags(top).find((c) => local(c.name) === "channel") ?? top);
  const own = (node, name) => tags(node).find((c) => local(c.name) === name && !/^(itunes|media):/i.test(c.name));
  const say = (node, ...names) => {
    for (const n of names) {
      const hit = own(node, n);
      const s = hit && rawText(hit).trim();
      if (s) return s;
    }
    return "";
  };
  const linkOf = (node) => {
    const links = tags(node).filter((c) => local(c.name) === "link");
    const pick = links.find((l) => l.attribs.href && (l.attribs.rel ?? "alternate") === "alternate") ?? links.find((l) => !l.attribs.href && rawText(l).trim());
    const href = pick ? (pick.attribs.href ?? rawText(pick)) : "";
    return href ? web(href, base) : null;
  };
  const entries = [...walk(top)].filter((c) => local(c.name) === (atom ? "entry" : "item"));
  const items = entries.map((e) => {
    const guid = own(e, "guid");
    const id = say(e, "guid", "id");
    // An XHTML content is nodes, not text: its words are enough here.
    const media = [...walk(e)].find((c) => c.name.toLowerCase() === "media:description");
    const html = say(e, "encoded", "content", "description", "summary") || (media ? rawText(media).trim() : "");
    const link = linkOf(e) ?? (guid && (guid.attribs.isPermaLink ?? "true") !== "false" ? web(id, base) : null) ?? web(tags(e).find((c) => local(c.name) === "enclosure")?.attribs.url ?? "", base);
    const by = own(e, "creator") ?? own(e, "author");
    const name = by ? (own(by, "name") ?? by) : null;
    return { key: id || link || say(e, "title"), link, title: plain(say(e, "title")), date: when(say(e, "pubdate", "published", "date", "updated")), author: name ? oneLine(rawText(name)).slice(0, 100) : "", html };
  });
  return { title: plain(say(channel, "title")), site: linkOf(channel), items: items.filter((i) => i.key) };
}

function jsonFeed(text, base) {
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(v?.items) || !/jsonfeed\.org/.test(String(v.version))) return null;
  const str = (x) => (typeof x === "string" ? x : "");
  return {
    title: str(v.title),
    site: web(str(v.home_page_url), base),
    items: v.items
      .filter((i) => i && typeof i === "object")
      .map((i) => ({ key: String(i.id ?? i.url ?? ""), link: web(str(i.url) || str(i.external_url), base), title: oneLine(str(i.title)), date: when(str(i.date_published)), author: str(i.authors?.[0]?.name ?? i.author?.name), html: str(i.content_html) || str(i.content_text) || str(i.summary) }))
      .filter((i) => i.key),
  };
}

/** The feeds of an OPML file: [{url, title}]. */
export function parseOpml(text) {
  if (!/<opml[\s>]/i.test(text.slice(0, 2000))) return null;
  return [...walk(parseXml(text))]
    .filter((n) => n.name.toLowerCase() === "outline")
    .map((n) => ({ url: web(n.attribs.xmlUrl ?? n.attribs.xmlurl ?? ""), title: n.attribs.title ?? n.attribs.text ?? "" }))
    .filter((f) => f.url);
}

/** What a web page says of itself: its feeds, its title, whether it is one article (not a site's front). */
export function parsePage(text, url) {
  const nodes = [...walk(parseHtml(text))];
  const meta = (key) => nodes.find((n) => n.name === "meta" && (n.attribs.property === key || n.attribs.name === key))?.attribs.content ?? "";
  const feeds = nodes
    .filter((n) => n.name === "link" && /\balternate\b/i.test(n.attribs.rel ?? "") && /(rss|atom)\+xml|feed\+json/i.test(n.attribs.type ?? ""))
    .map((n) => ({ url: web(n.attribs.href ?? "", url), title: n.attribs.title ?? "" }))
    .filter((f) => f.url);
  const title = nodes.find((n) => n.name === "title");
  return { title: oneLine(meta("og:title") || (title ? rawText(title) : "")), feeds, article: /^(article|video)/i.test(meta("og:type")) };
}

/** The feed of an address whose site keeps it at a known place, or null. */
export function knownFeed(url) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  const p = u.pathname.split("/").filter(Boolean);
  if (host === "github.com" && p.length === 2) return `https://github.com/${p[0]}/${p[1]}/releases.atom`;
  if (host === "bsky.app" && p[0] === "profile" && p.length === 2) return `https://bsky.app/profile/${p[1]}/rss`;
  if (host === "zenn.dev" && (p.length === 1 || (p[0] === "topics" && p.length === 2))) return `https://zenn.dev/${p.join("/")}/feed`;
  if (host === "qiita.com" && p[0] === "tags" && p.length === 2) return `https://qiita.com/tags/${p[1]}/feed`;
  if (host === "qiita.com" && p.length === 1) return `https://qiita.com/${p[0]}/feed`;
  if (host === "note.com" && p.length === 1) return `https://note.com/${p[0]}/rss`;
  if (host === "news.ycombinator.com" && p.length <= 1 && !u.search) return "https://news.ycombinator.com/rss";
  if (host === "arxiv.org" && p[0] === "list" && p[1]) return `https://rss.arxiv.org/rss/${p[1]}`;
  return null;
}

/** The id of the YouTube video an address shows, or null. */
export function videoId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? (u.searchParams.get("v") ?? /^\/(?:shorts|live)\/([\w-]+)/.exec(u.pathname)?.[1]) : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
