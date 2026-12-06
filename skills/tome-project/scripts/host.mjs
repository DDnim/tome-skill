// Which GitHub a project is on and which of gh's logins its calls go as,
// and what that GitHub has.
//
// A project keeps `host` and `login` (projects.json), and `via: "gh"`
// (with `source`) when it goes as gh's own account. Opened without `--as`,
// it goes as gh's current account on that host: a login gh keeps, or gh's
// own when that comes from a token variable (or gh is older than 2.81),
// kept from then on; opened again with `--as`, as that login gh keeps;
// opened again without it, a login gh keeps stays, and gh's own is looked
// at again (the variable renamed, or a login gh keeps now).
// Every gh call of a project is made inside `withAccount(entry, …)`; gh.mjs
// refuses a call made outside.
//
// What a GitHub other than github.com has is asked once (caps.CAPS_QUERY,
// 1 point) and kept a day in `hosts.json`, by host; github.com is never
// asked: it has everything.

import path from "node:path";
import { ALL, CAP_WORDS, CAPS, CAPS_QUERY, capsFrom, lacking } from "./caps.mjs";
import { as, current, DOTCOM, GhError, graphql, isTokenVar, loginFix, logins, ownAccount, tokenVars, varRejected } from "./gh.mjs";
import { atomicWrite, Fail, homeDir, hostOf, LOGIN, now, Projects, readJson, withLock } from "./store.mjs";

const CAPS_MS = 24 * 3600 * 1000;
const hostsFile = () => path.join(homeDir(), "hosts.json");

const notLoggedIn = (host) =>
  new GhError("auth", `gh is not logged in to ${host === DOTCOM ? "GitHub" : host}, and no ${tokenVars(host).join(" or ")} is set for it. Run it once in a terminal:`, { fix: loginFix(host), detail: { host } });

/**
 * The account a project opened without `--as` goes as: gh's current one on
 * that host, asked with that host's token variables. A login gh keeps:
 * {login}. gh's own from a variable: {login, via: "gh", source: its name}.
 * A gh older than 2.81 (no `auth status --json`): gh's own, GitHub telling
 * who it is (1 point). None: a GhError that tells what to run.
 */
export async function defaultAccount(host) {
  const own = await ownAccount(host);
  if (own?.old) {
    const d = await as({ host, login: null, via: "gh", source: null, caps: null }, () => graphql("query Viewer { viewer { login } }"));
    if (typeof d.viewer?.login !== "string" || !d.viewer.login) throw notLoggedIn(host);
    return { login: d.viewer.login, via: "gh", source: null };
  }
  if (own && !own.login && isTokenVar(own.source)) {
    // gh could not ask (no such host, a timeout): that is said, not that the token is bad.
    if (own.why === "unreached") throw new GhError("gh", `gh could not reach ${host === DOTCOM ? "GitHub" : host} to ask whose token is in $${own.source}: nothing was sent. Try again when it can be reached.`, { detail: { host, source: own.source } });
    throw varRejected(host, own.source);
  }
  if (!own?.login) throw notLoggedIn(host);
  if (isTokenVar(own.source)) return { login: own.login, via: "gh", source: own.source };
  return { login: own.login };
}

/** `--as LOGIN` checked: one of gh's logins on that host (it is never logged in here). */
export async function checkLogin(host, login) {
  if (!LOGIN.test(login ?? "")) throw new Fail("Invalid", `--as wants a GitHub login, not ${JSON.stringify(login)}`);
  // A gh older than 2.81 cannot tell its logins: logins() says so (a GhError), and --as is refused.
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
export async function capsOf(host, acct) {
  if (host === DOTCOM) return ALL;
  const had = kept(host);
  if (had) return had;
  // Two projects on one host, as one account, read at once in this process: one question. As two accounts:
  // a question each (one account's trouble, such as no token, is not the other's).
  const key = `${homeDir()}|${host}|${acct.via === "gh" ? `gh:${acct.source ?? ""}` : acct.login}`;
  if (!asking.has(key)) {
    const q = (async () => {
      const data = await as({ ...acct, host, caps: null }, () => graphql(CAPS_QUERY));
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
/** The questions of what a host has that are on their way, by home, host and account. */
const asking = new Map();

/** What the hosts asked know, for `status`: {host: {at, lacks}}. */
export function hostsKnown() {
  const all = readJson(hostsFile());
  const out = {};
  if (!all || typeof all !== "object") return out;
  for (const [h, v] of Object.entries(all)) if (v?.caps) out[h] = { at: v.at, lacks: lacking(v.caps) };
  return out;
}

/** A project's account as gh.mjs takes it: {host, login} or {host, login, via: "gh", source}. */
export const accountIn = (entry) => ({ host: hostOf(entry.host ?? DOTCOM), login: entry.login ?? null, ...(entry.via === "gh" ? { via: "gh", source: entry.source ?? null } : {}) });

/**
 * The account a project's calls go as: {host, login, via?, source?, caps}.
 * One opened before projects kept a login: as one opened without `--as`
 * now (defaultAccount), kept.
 */
export async function accountOf(entry, projects = new Projects()) {
  const host = hostOf(entry.host ?? DOTCOM);
  if (!entry.login) {
    const a = await defaultAccount(host);
    const fields = { host, login: a.login, via: a.via, source: a.source };
    projects.update(entry.id, fields);
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined) Reflect.deleteProperty(entry, k);
      else entry[k] = v;
    }
  }
  const acct = accountIn(entry);
  const caps = await capsOf(host, acct);
  if (caps.projects === false && entry.kind === "project") throw new GhError("gh", `${host} has no GitHub Projects (its GitHub Enterprise Server is older than 3.7).`);
  return { ...acct, caps };
}

/** Whether two accounts are one (the same host and login, and the same sort). */
export const sameAccount = (a, b) => !!a && !!b && a.host === b.host && (a.via ?? null) === (b.via ?? null) && typeof a.login === "string" && typeof b.login === "string" && a.login.toLowerCase() === b.login.toLowerCase();

/** Runs `fn` with every gh call in it going as the project's account (as the one it runs in already, when it is that). */
export async function withAccount(entry, fn, projects) {
  const now = current();
  if (now?.caps && entry.login && sameAccount(now, accountIn(entry))) return fn();
  const acct = await accountOf(entry, projects);
  return as(acct, fn);
}

/** How a project's account is said: `monalisa`, or `monalisa ($GH_TOKEN)` for gh's own from a variable, `monalisa (gh's own)` for an older gh's. */
export const accountWord = (e) => (!e?.login ? null : e.via === "gh" ? `${e.login} (${isTokenVar(e.source) ? `$${e.source}` : "gh's own"})` : e.login);

/** "Me": the login the calls here go as (the project's account), else who the snapshot was read as. */
export const meNow = (snap) => current()?.login ?? snap?.viewer ?? null;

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
