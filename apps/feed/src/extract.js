// What the tome-feed skill takes from packages, bundled into one file
// (skills/tome-feed/scripts/vendor/extract.mjs): defuddle, which finds the
// article in a web page and writes it as Markdown, on linkedom's DOM; and
// htmlparser2, which reads feeds (also one cut off in the middle).
import { Defuddle } from "defuddle/node";
import { parseDocument } from "htmlparser2";
import { parseHTML } from "linkedom";

/** A web page's article: {title, author, published, site, markdown, words}. Asks nothing of the network. */
export async function article(html, url) {
  const { document } = parseHTML(html);
  const r = await Defuddle(document, url, { markdown: true, useAsync: false });
  return { title: r.title ?? "", author: r.author ?? "", published: r.published ?? "", site: r.site ?? "", markdown: r.content ?? "", words: r.wordCount ?? 0 };
}

/** A tree of nodes ({type, name, attribs, children, data}) of XML, or of HTML. */
export const xml = (text) => parseDocument(text, { xmlMode: true, decodeEntities: true });
export const html = (text) => parseDocument(text, { decodeEntities: true });
