// Which GitHub a project is on and which of gh's logins its calls go as,
// and what that GitHub has.
//
// A project keeps `host` and `login` (projects.json). Opened without
// `--as`, it goes as gh's current account on that host, kept from then on;
// opened again with `--as`, as that one. Every gh call of a project is made
// inside `withAccount(entry, …)`; gh.mjs refuses a call made outside.
//
// What a GitHub other than github.com has is asked once (caps.CAPS_QUERY,
// 1 point) and kept a day in `hosts.json`, by host; github.com is never
// asked: it has everything.

import path from "node:path";
import { ALL, CAP_WORDS, CAPS, CAPS_QUERY, capsFrom, lacking } from "./caps.mjs";
import { as, current, DOTCOM, GhError, graphql, loginFix, logins } from "./gh.mjs";
import { atomicWrite, Fail, homeDir, hostOf, LOGIN, now, Projects, readJson, withLock } from "./store.mjs";

const CAPS_MS = 24 * 3600 * 1000;
const hostsFile = () => path.join(homeDir(), "hosts.json");

/** gh's current account on a host (as gh keeps it, never from a token variable), or a GhError that tells what to run. */
export async function activeLogin(host) {
  const list = (await logins(host))[host] ?? [];
  const a = list.find((x) => x.active && x.ok) ?? list.find((x) => x.active) ?? null;
  if (!a) throw new GhError("auth", host === DOTCOM ? "gh is not logged in to GitHub. Run it once in a terminal:" : `gh is not logged in to ${host}. Run it once in a terminal:`, { fix: loginFix(host), detail: { host } });
  return a.login;
}

/** `--as LOGIN` checked: one of gh's logins on that host (it is never logged in here). */
export async function checkLogin(host, login) {
  if (!LOGIN.test(login ?? "")) throw new Fail("Invalid", `--as wants a GitHub login, not ${JSON.stringify(login)}`);
  const list = (await logins(host))[host] ?? [];
  if (!list.some((x) => x.login.toLowerCase() === login.toLowerCase())) {
    throw new GhError("auth", `gh has no login as ${login} on ${host}. Run it once in a terminal (and log in as ${login}):`, { fix: loginFix(host), detail: { login, host } });
  }
  return list.find((x) => x.login.toLowerCase() === login.toLowerCase()).login;
}

/** What a host's answer kept in hosts.json says, if it is a day old at most and whole. */
function kept(host, at = Date.now()) {
  const all = readJson(hostsFile());
  const v = all && typeof all === "object" && Object.hasOwn(all, host) ? all[host] : null;
  if (!v || typeof v.at !== "string" || at - Date.parse(v.at) > CAPS_MS || !v.caps || typeof v.caps !== "object") return null;
  if (!CAPS.every((c) => typeof v.caps[c] === "boolean")) return null;
  return v.caps;
}

/**
 * What a host has: github.com, everything (never asked); another, its
 * answer of the last day, or asked now as this login (1 point) and kept.
 * Two processes asking at once each write their host's answer, read,
 * changed and written under hosts.json's lock: neither loses another
 * host's.
 */
export async function capsOf(host, login) {
  if (host === DOTCOM) return ALL;
  const had = kept(host);
  if (had) return had;
  // Two projects on one host read at once in this process: one question.
  const key = `${homeDir()}|${host}`;
  if (!asking.has(key)) {
    const q = (async () => {
      const data = await as({ host, login, caps: null }, () => graphql(CAPS_QUERY));
      const caps = capsFrom(data);
      withLock(hostsFile(), () => {
        const all = readJson(hostsFile());
        const next = all && typeof all === "object" && !Array.isArray(all) ? all : {};
        next[host] = { at: now(), caps };
        atomicWrite(hostsFile(), JSON.stringify(next, null, 2));
      });
      return caps;
    })();
    asking.set(key, q);
    q.finally(() => asking.delete(key)).catch(() => {});
  }
  return asking.get(key);
}
/** The questions of what a host has that are on their way, by home and host. */
const asking = new Map();

/** What the hosts asked know, for `status`: {host: {at, lacks}}. */
export function hostsKnown() {
  const all = readJson(hostsFile());
  const out = {};
  if (!all || typeof all !== "object") return out;
  for (const [h, v] of Object.entries(all)) if (v?.caps) out[h] = { at: v.at, lacks: lacking(v.caps) };
  return out;
}

/**
 * The account a project's calls go as: {host, login, caps}. One opened
 * before projects kept a login: gh's current account on its host, kept now.
 */
export async function accountOf(entry, projects = new Projects()) {
  const host = hostOf(entry.host ?? DOTCOM);
  let login = entry.login;
  if (!login) {
    login = await activeLogin(host);
    projects.update(entry.id, { host, login });
    entry.host = host;
    entry.login = login;
  }
  const caps = await capsOf(host, login);
  if (caps.projects === false && entry.kind === "project") throw new GhError("gh", `${host} has no GitHub Projects (its GitHub Enterprise Server is older than 3.7).`);
  return { host, login, caps };
}

/** Runs `fn` with every gh call in it going as the project's account (as the one it runs in already, when it is that). */
export async function withAccount(entry, fn, projects) {
  const now = current();
  if (now && now.host === hostOf(entry.host ?? DOTCOM) && entry.login && now.login === entry.login && now.caps) return fn();
  const acct = await accountOf(entry, projects);
  return as(acct, fn);
}

/** The capabilities of the account the calls here go as: everything on github.com, and when no account is known. */
export const capsNow = () => current()?.caps ?? ALL;

/** Thrown before anything is sent when the host lacks what an operation needs: the person reads why. */
export class Lacks extends Fail {
  constructor(cap, host = current()?.host ?? DOTCOM) {
    super("Invalid", `${host} has no ${CAP_WORDS[cap] ?? cap}: GitHub Enterprise Server adds it in a later version.`, { hold: "host", lacks: cap, host });
  }
}
/** Refuses, before anything is sent, what the account's host lacks. */
export function need(cap) {
  if (capsNow()[cap] === false) throw new Lacks(cap);
}

/** A host as the page and `status` show it: {name, kind, lacks}. */
export function hostFacts(entry, caps) {
  const name = hostOf(entry.host ?? DOTCOM);
  return { name, dotcom: name === DOTCOM, lacks: caps ? lacking(caps) : [] };
}

/** What a host's lack is called, for words outside the page. */
export const capWord = (cap) => CAP_WORDS[cap] ?? cap;
