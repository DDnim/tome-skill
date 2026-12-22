// Getting a page or a feed from the web, for tome-feed. The addresses come
// from feeds other people write, so what is on this computer or its network
// is never asked: every name is checked as it is looked up, at every
// redirect. No cookies, no login.

import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import zlib from "node:zlib";

const AGENT = "Mozilla/5.0 (compatible; tome-feed/1.0; local feed reader)";
const REDIRECTS = 6;

/** An address of this computer or of a private network. */
export function isPrivate(ip) {
  const v4 = /^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  const s = ip.toLowerCase();
  return s === "::" || s === "::1" || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || s.startsWith("ff") || s.startsWith("::ffff:");
}

const no = (host) => Object.assign(new Error(`${host} is on this computer or its network`), { code: "EPRIVATE" });
// The tests serve their feeds on this computer.
const localOk = () => process.env.TOME_FEED_ALLOW_LOCAL === "1";

function lookup(host, options, done) {
  dns.lookup(host, { ...options, all: true }, (e, list) => {
    if (e) return done(e);
    if (!localOk() && list.some((a) => isPrivate(a.address))) return done(no(host));
    if (options.all) done(null, list);
    else done(null, list[0].address, list[0].family);
  });
}

function once(url, { headers, max, ms }) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return reject(new Error(`not a web address: ${url}`));
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && isPrivate(host) && !localOk()) return reject(no(host));
    let over = false;
    const end = (fn, v) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      fn(v);
    };
    const req = (u.protocol === "https:" ? https : http).get(u, { agent: false, lookup, headers: { "user-agent": AGENT, accept: "*/*", "accept-encoding": "gzip, deflate, br", ...headers } }, (res) => {
      const { statusCode: status, headers: got } = res;
      if (status >= 300 && status < 400 && got.location) {
        res.resume();
        return end(resolve, { status, to: new URL(got.location, u).href });
      }
      const how = String(got["content-encoding"] ?? "").toLowerCase();
      const unzip = how === "gzip" || how === "x-gzip" ? zlib.createGunzip() : how === "deflate" ? zlib.createInflate() : how === "br" ? zlib.createBrotliDecompress() : null;
      const body = unzip ? res.pipe(unzip) : res;
      const chunks = [];
      let size = 0;
      // What is longer than `max` is cut there: the newest of a long feed comes first.
      const finish = (cut) => end(resolve, { status, url: u.href, headers: got, body: Buffer.concat(chunks).subarray(0, max), cut });
      body.on("data", (c) => {
        chunks.push(c);
        size += c.length;
        if (size >= max) {
          finish(true);
          req.destroy();
        }
      });
      body.on("end", () => finish(false));
      body.on("error", (e) => end(reject, e));
      res.on("error", (e) => end(reject, e));
    });
    const timer = setTimeout(() => {
      end(reject, new Error("it took too long to answer"));
      req.destroy();
    }, ms);
    req.on("error", (e) => end(reject, e));
  });
}

/** The answer to a GET: {status, url (after redirects), headers, body (Buffer), cut}. */
export async function get(url, { headers = {}, max = 3 * 1024 * 1024, ms = 15000 } = {}) {
  let at = url;
  for (let i = 0; i <= REDIRECTS; i++) {
    const r = await once(at, { headers, max, ms });
    if (!r.to) return r;
    at = r.to;
  }
  throw new Error("too many redirects");
}

/** A body as text, in the encoding it says it has. */
export function textOf({ body, headers }) {
  const head = body.subarray(0, 2048).toString("latin1");
  const name = /charset=["']?([\w-]+)/i.exec(headers["content-type"] ?? "")?.[1] ?? /<\?xml[^>]*encoding=["']([\w-]+)/i.exec(head)?.[1] ?? /<meta[^>]*charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(name).decode(body);
  } catch {
    return body.toString("utf8");
  }
}

/** Runs `fn` over the list, `n` at a time; the answers in order. `fn` handles its own errors. */
export async function pool(list, n, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i], i);
      }
    }),
  );
  return out;
}
