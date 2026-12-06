// Every call to GitHub goes through `gh`, logged in as the person: this
// file starts it, reads its answer, and tells what went wrong in words a
// person can act on (no login, no `project` scope, the rate limit, a repo
// that is not there). It never stores or prints a token.
//
// Each call goes as a project's account (`as`), of one of two sorts:
// - a login gh keeps (`{host, login}`): right before the call,
//   `gh auth token --hostname H --user L` gives that login's token, which is
//   put in that one call's environment only (GH_TOKEN, or GH_ENTERPRISE_TOKEN
//   on a GitHub Enterprise Server) with `--hostname H`; gh's own current
//   account is never switched. No token: nothing is sent, and the person is
//   told what to run.
// - gh's own (`{host, login, via: "gh", source}`): the account gh goes as by
//   itself, from a token variable (`source`: GH_TOKEN in a Codespace, a CI
//   job, a container) or, on a gh older than 2.81 (`source` null), whatever
//   gh is logged in as. That one variable is passed on as it is (an older
//   gh's: the variables of that host's sort), with `--hostname H`; no token
//   passes through here. A process where that variable is not set sends
//   nothing as it (gh would go as some other login). Before changes, GitHub
//   is asked who that is (1 point): another login than the project's, and
//   nothing is sent. The answer is kept for the process only when that
//   variable is set in it (its token is one login's whoever switches gh).
//   Else (an older gh) a batch of changes (`oneBatch`) is pinned to the
//   token gh gives at its first change (`gh auth token --hostname H`): its
//   login asked once, every later call of the batch goes with that token
//   (gh switched meanwhile changes nothing of it); a gh with no `auth
//   token` (older than 2.17) is asked before each change.
// A call with no account is not sent.
//
// `$TOME_PROJECT_GH` names another gh (the tests' fake one): an executable,
// or a `.mjs` / `.js` file run with this Node.

import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { declared, fit } from "./caps.mjs";

const RUN_MS = 90 * 1000;

/** What went wrong at GitHub, by kind: "nogh", "auth", "scope", "rate", "notfound", "gh". `fix`: a command the person runs. */
export class GhError extends Error {
  constructor(kind, message, { fix = null, detail = null } = {}) {
    super(message);
    this.kind = kind;
    this.fix = fix;
    this.detail = detail;
  }
}

export const SCOPE_FIX = "gh auth refresh -s project";
export const SCOPE_TEXT = "Reading a GitHub Project needs the project scope, which gh's login does not have yet. Run it once in a terminal:";
/** The gh that has `gh auth status --json` (and `gh auth token --user`, from 2.40): what `--as` needs. */
export const GH_FOR_AS = "2.81.0";
/** What a gh too old for a question says. */
const OLD_GH = /unknown (?:shorthand )?flag|unknown command/i;
/** A token as gh gives it: visible ASCII only. Anything else is not used (nor ever put in an error). */
const TOKEN = /^[\x21-\x7e]+$/;

export const DOTCOM = "github.com";
/** github.com, GitHub Enterprise Cloud with data residency (`*.ghe.com`), or a GitHub Enterprise Server ("server"). */
export const hostKind = (host) => (host === DOTCOM ? "dotcom" : /\.ghe\.com$/i.test(host) ? "ghe-cloud" : "server");
/** The variable gh reads a host's token from: GitHub Enterprise Server has its own. */
export const tokenVar = (host) => (hostKind(host) === "server" ? "GH_ENTERPRISE_TOKEN" : "GH_TOKEN");
/** The token variables gh reads for a host, in its order: GitHub Enterprise Server's two, or the other two. */
export const tokenVars = (host) => (hostKind(host) === "server" ? ["GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"] : ["GH_TOKEN", "GITHUB_TOKEN"]);
/** Whether gh's `tokenSource` names a variable (gh's own account came from it), not a login gh keeps. */
export const isTokenVar = (source) => /^(?:GH|GITHUB)_(?:ENTERPRISE_)?TOKEN$/.test(String(source ?? ""));
/** What the person runs to log gh in on a host (they run it, never this script). */
export const loginFix = (host) => (!host || host === DOTCOM ? "gh auth login" : `gh auth login --hostname ${host}`);
/** What the person runs for the project scope: gh refreshes the host's active account. */
export const scopeFix = (host) => (!host || host === DOTCOM ? SCOPE_FIX : `gh auth refresh -s project --hostname ${host}`);

const ACCOUNT = new AsyncLocalStorage();
/** Runs `fn` as this account ({host, login, caps}): every gh call made in it goes to that host as that login. */
export const as = (account, fn) => ACCOUNT.run(account, fn);
/** The account the calls made here go as, or null. */
export const current = () => ACCOUNT.getStore() ?? null;

/** gh's variables that pick a token, a host or a repo, or print requests: never passed on, so a call goes only as its account. */
const PICKS = ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN", "GH_HOST", "GH_REPO", "GH_DEBUG", "DEBUG"];
function cleanEnv() {
  const env = { ...process.env, GH_PROMPT_DISABLED: "1", NO_COLOR: "1", GH_NO_UPDATE_NOTIFIER: "1" };
  for (const k of PICKS) delete env[k];
  return env;
}
/** The token variables of a host's sort that are set, as they are (gh's own account on that host): {name: value}. */
function ownVars(host) {
  return Object.fromEntries(tokenVars(host).filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
}
/** What gh's own account goes with: the one variable it was opened from (not whichever of its sort is set), or an older gh's, the variables of that host's sort. */
const varsOf = (acct) => (isTokenVar(acct.source) ? (process.env[acct.source] ? { [acct.source]: process.env[acct.source] } : {}) : ownVars(acct.host));
/** A project of a token variable that this process has not: nothing goes as it (gh would go as its stored login, or with no token). */
const noVar = (acct) =>
  new GhError("auth", `This project goes as ${acct.login ?? "gh's own account"} by $${acct.source} on ${acct.host}, and ${acct.source} is not set in this process: nothing was read or sent. Start the page from a shell where ${acct.source} is set (stop it, then open the project there), or open the project --as one of gh's logins.`, { fix: null, detail: { host: acct.host, login: acct.login ?? null, source: acct.source, absent: true } });
/** Cuts what must never be kept (a token) out of what gh said. */
const cut = (r, secrets) => {
  let { stdout, stderr } = r;
  for (const t of secrets) if (t) [stdout, stderr] = [stdout.split(t).join("[token]"), stderr.split(t).join("[token]")];
  return { ...r, stdout, stderr };
};

function command() {
  const v = process.env.TOME_PROJECT_GH;
  if (!v) return ["gh"];
  return /\.(m?js)$/.test(v) ? [process.execPath, v] : [v];
}

/**
 * Runs gh with these words: {code, stdout, stderr}. Inside `as`, it goes
 * as that account; `bare`, as gh is (only gh's own questions about its
 * logins, and the repo of a folder); with neither, nothing is run.
 */
export async function run(args, { input = null, cwd = undefined, ms = RUN_MS, bare = false } = {}) {
  const env = cleanEnv();
  if (bare) return start(args, { input, cwd, ms, env });
  const acct = current();
  if (!acct?.host || (!acct?.login && acct?.via !== "gh")) throw new GhError("gh", "A call to GitHub had no account to go as: nothing was sent.");
  const call = args[0] === "api" ? [...args, "--hostname", acct.host] : args;
  if (acct.via === "gh") {
    // gh's own account: its variable as it is; none passes through here. Not set in this process: not sent.
    if (isTokenVar(acct.source) && !process.env[acct.source]) throw noVar(acct);
    // An older gh's, in a batch pinned to one token: that token, as a login gh keeps goes (cut out of what gh says).
    const pin = pinned(acct) ? null : BATCH.getStore()?.pins.get(batchKey(acct));
    if (pin?.token) return cut(await start(call, { input, cwd, ms, env: { ...env, GH_HOST: acct.host, [tokenVar(acct.host)]: pin.token } }), [pin.token]);
    const vars = varsOf(acct);
    return cut(await start(call, { input, cwd, ms, env: { ...env, ...vars, GH_HOST: acct.host } }), Object.values(vars));
  }
  const token = await tokenOf(acct, env);
  // Never kept anywhere: if gh ever said it back, it is cut out here.
  return cut(await start(call, { input, cwd, ms, env: { ...env, GH_HOST: acct.host, [tokenVar(acct.host)]: token } }), [token]);
}

/** The login's token on its host, for one call: nothing else holds it. None: a GhError, and nothing is sent. */
async function tokenOf(acct, env) {
  const r = await start(["auth", "token", "--hostname", acct.host, "--user", acct.login], { ms: 20 * 1000, env });
  const token = r.code === 0 ? r.stdout.trim() : "";
  if (r.code !== 0 && OLD_GH.test(r.stderr)) throw new GhError("nogh", `This gh is too old to go as one of its logins (gh auth token --user): update gh to ${GH_FOR_AS} or newer. Nothing was sent.`, { fix: "brew upgrade gh", detail: { login: acct.login, host: acct.host } });
  if (!token || !TOKEN.test(token)) throw new GhError("auth", `gh has no login as ${acct.login} on ${acct.host}: nothing was sent. Run it once in a terminal:`, { fix: loginFix(acct.host), detail: { login: acct.login, host: acct.host } });
  return token;
}

function start(args, { input, cwd, ms, env }) {
  const [bin, ...pre] = command();
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, [...pre, ...args], { cwd, stdio: ["pipe", "pipe", "pipe"], env });
    } catch {
      // Its words may hold the environment (a token): never said.
      return reject(new GhError("nogh", "gh could not be started (its command or its environment was refused): nothing was sent."));
    }
    const out = [];
    const err = [];
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, ms);
    child.stdout.on("data", (c) => out.push(c));
    child.stderr.on("data", (c) => err.push(c));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e.code === "ENOENT" ? new GhError("nogh", "gh is not installed: see https://cli.github.com", { fix: "brew install gh && gh auth login" }) : new GhError("nogh", `gh could not be started (${typeof e.code === "string" ? e.code : "error"}): nothing was sent.`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8"), timedOut });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input ?? "");
  });
}

/** What gh said when it failed, as a GhError. */
export function failure(stderr, errors = []) {
  const types = errors.map((e) => e?.type);
  const said = [stderr, ...errors.map((e) => e?.message ?? "")].join("\n");
  const host = current()?.host ?? DOTCOM;
  if (types.includes("INSUFFICIENT_SCOPES") || /read:project|required scopes.*project|scopes: \['?project/i.test(said)) return new GhError("scope", SCOPE_TEXT, { fix: scopeFix(host) });
  if (types.includes("RATE_LIMITED") || /rate limit/i.test(said)) return new GhError("rate", "GitHub's rate limit for this hour is used up: it waits until it resets.");
  if (/gh auth login|not logged in|authentication required|HTTP 401|Bad credentials/i.test(said)) {
    // gh's own account from a variable: logging gh in changes nothing while it is set.
    const a = current();
    if (a?.via === "gh" && isTokenVar(a.source)) return varRejected(host, a.source);
    return new GhError("auth", "gh is not logged in to GitHub. Run it once in a terminal:", { fix: loginFix(host) });
  }
  if (types.includes("NOT_FOUND") || /Could not resolve to a|HTTP 404|Not Found/i.test(said)) return new GhError("notfound", (errors.find((e) => e?.type === "NOT_FOUND")?.message ?? said.trim().split("\n")[0]) || "not found");
  const first = errors[0]?.message ?? said.trim().split("\n").find((l) => l.trim()) ?? "gh failed";
  return new GhError("gh", first.replace(/^gh: /, ""), { detail: said.trim().slice(0, 2000) });
}

/** A project of a token variable whose token is another login's in this process (another shell's GH_TOKEN): nothing read here is kept, and the project is not taken over. */
export const otherVar = (acct, heard) =>
  new GhError("auth", `This project goes as ${acct.login} by $${acct.source} on ${acct.host}, and ${acct.source} here holds ${heard}'s token: nothing read here was kept. Stop the page and open the project again from the shell it was opened in; or open it again here without --as to have it go as ${heard} from now on.`, { fix: null, detail: { host: acct.host, login: acct.login, source: acct.source, other: heard } });

/** A token variable's token that GitHub does not take (revoked, expired, made up). */
export const varRejected = (host, source) =>
  new GhError("auth", `${host === DOTCOM ? "GitHub" : host} does not take the token in $${source}: set it to a good token, or unset it and log gh in. Nothing was sent.`, { fix: null, detail: { host, source, rejected: true } });

/** What gh said when it failed, as a GhError; a missing scope with the commands for the account the call went as. */
async function failed(stderr, errors = []) {
  const e = failure(stderr, errors);
  if (e.kind !== "scope") return e;
  const acct = current();
  if (!acct) return e;
  const help = await scopeHelp(acct).catch(() => null);
  return help ? new GhError("scope", help.text, { fix: help.fix, detail: { login: acct.login ?? null, host: acct.host, ...help.who } }) : e;
}

/**
 * What the person does for the project scope of this account. gh refreshes
 * only a host's active account ("to refresh the credentials for an inactive
 * account, you will have to use gh auth switch to that account first"):
 * another login is switched to, refreshed, and switched back, by the person.
 * A token variable's account has no refresh: that token needs the scope.
 */
export async function scopeHelp(acct) {
  const { host, login } = acct;
  if (acct.via === "gh" && isTokenVar(acct.source)) {
    return { text: `Reading a GitHub Project needs the project scope, which the token in $${acct.source}${login ? ` (${login})` : ""} does not have: give that token the project scope (a classic token: project; a fine-grained one: Projects, read and write), or log gh in and open the project --as that login.`, fix: null, who: { source: acct.source } };
  }
  if (acct.via === "gh" || !login) return { text: SCOPE_TEXT, fix: scopeFix(host) };
  const list = (await logins(host))[host] ?? [];
  const active = list.find((x) => x.active)?.login ?? null;
  if (!active || active.toLowerCase() === login.toLowerCase()) return { text: `Reading a GitHub Project needs the project scope, which gh's login ${login} does not have yet. Run it once in a terminal:`, fix: scopeFix(host) };
  return {
    text: `Reading a GitHub Project needs the project scope, which gh's login ${login} does not have yet. gh refreshes only the active account on ${host} (${active}): in a terminal, switch gh to ${login}, refresh, and switch back to ${active}:`,
    fix: [`gh auth switch --hostname ${host} --user ${login}`, `gh auth refresh -s project --hostname ${host}`, `gh auth switch --hostname ${host} --user ${active}`].join(" && "),
    who: { active },
  };
}

/**
 * The query as the account's host takes it (`caps.fit`): on a host that
 * lacks something, its fields are cut, and the variables only they used are
 * not sent. On github.com, the very query and variables given.
 */
function fitted(query, variables) {
  const caps = current()?.caps;
  const q = caps ? fit(query, caps) : query;
  if (q === query) return { query, variables };
  const keep = declared(q);
  return { query: q, variables: Object.fromEntries(Object.entries(variables).filter(([k]) => keep.has(k))) };
}

/**
 * Asks GitHub's GraphQL API: the `data` of the answer. Errors on parts of
 * the answer that still came (a node one may not see) are kept in
 * `data.__errors`; an answer with no data throws a GhError.
 */
export async function graphql(query, variables = {}) {
  const r = await run(["api", "graphql", "--input", "-"], { input: JSON.stringify(fitted(query, variables)) });
  let v = null;
  try {
    v = JSON.parse(r.stdout);
  } catch {
    v = null;
  }
  const errors = Array.isArray(v?.errors) ? v.errors : [];
  if (errors.some((e) => e?.type === "INSUFFICIENT_SCOPES")) throw await failed(r.stderr, errors);
  const data = v?.data && typeof v.data === "object" ? v.data : null;
  const empty = !data || Object.entries(data).every(([k, x]) => k === "rateLimit" || k === "viewer" || x === null);
  if (empty && (errors.length || r.code !== 0)) throw await failed(r.stderr, errors);
  if (!data) throw await failed(r.stderr || "gh gave no answer", errors);
  if (errors.length) Object.defineProperty(data, "__errors", { value: errors, enumerable: false });
  return data;
}

/**
 * How far apart changes go: `gap` ms at least between the end of one change
 * and the start of the next (GitHub asks for a second between requests that
 * change something); 0, no wait. The page's sending of proposals sets it
 * while it sends.
 */
export const pace = { gap: 0, last: 0 };

/** Turned down before anything was made: gh's login, a 4xx, the rate limit. Not a lost answer. */
const TURNED_DOWN = /HTTP 4\d\d|gh auth login|not logged in|authentication required|Bad credentials|rate limit/i;
/** GitHub's error types that say the change was turned down and nothing of it was made. */
const REFUSED_TYPES = ["NOT_FOUND", "FORBIDDEN", "UNPROCESSABLE", "INSUFFICIENT_SCOPES", "RATE_LIMITED", "UNAUTHORIZED", "MAX_NODE_LIMIT_EXCEEDED"];
/**
 * An error that says nothing was made: one of those types, or a query GitHub
 * would not run at all (its validation: `extensions.code`, such as
 * undefinedField). Any other ("Something went wrong while executing your
 * query", a timeout) may come after the change was made.
 */
export const refusedSurely = (e) => REFUSED_TYPES.includes(e?.type) || (typeof e?.extensions?.code === "string" && !e?.path);

/**
 * Sends one change (a mutation) and tells GitHub turning it down apart from
 * an answer that never came. GitHub's answer: its `data` (as graphql gives
 * it), or a GhError with GitHub's words. No answer (gh timed out, the
 * connection broke, GitHub failed with a 5xx): a GhError of kind "lost",
 * and the change may or may not have been made: look before sending again.
 */
export async function change(query, variables = {}) {
  const acct = current();
  if (acct?.via === "gh") await sameAs(acct);
  const wait = pace.last + pace.gap - Date.now();
  if (pace.gap > 0 && wait > 0) await new Promise((r) => setTimeout(r, wait));
  let r;
  try {
    r = await run(["api", "graphql", "--input", "-"], { input: JSON.stringify(fitted(query, variables)) });
  } finally {
    pace.last = Date.now();
  }
  let v = null;
  try {
    v = JSON.parse(r.stdout);
  } catch {
    v = null;
  }
  const answered = v && typeof v === "object" && (v.data !== undefined || Array.isArray(v.errors));
  if (!answered) {
    if (!r.timedOut && TURNED_DOWN.test(r.stderr)) throw await failed(r.stderr);
    throw new GhError("lost", r.timedOut ? "No answer came from GitHub in time: it may or may not have been made." : "No answer came from GitHub: it may or may not have been made.", { detail: r.stderr.trim().slice(0, 2000) || null });
  }
  const errors = Array.isArray(v.errors) ? v.errors : [];
  const data = v.data && typeof v.data === "object" ? v.data : null;
  if (!data || Object.values(data).every((x) => x === null)) {
    // An error that says it was turned down: nothing was made. Any other may come after it was made: the same as no answer.
    if (errors.length && errors.every(refusedSurely)) throw await failed(r.stderr, errors);
    if (!errors.length && TURNED_DOWN.test(r.stderr)) throw await failed(r.stderr);
    const said = errors.map((e) => e?.message).filter(Boolean).join("; ") || r.stderr.trim().split("\n")[0] || "an error with no words";
    throw new GhError("lost", `GitHub answered with an error that does not say whether it was made (${said}): it may or may not have been made.`, { detail: JSON.stringify(errors).slice(0, 2000) });
  }
  if (errors.length) Object.defineProperty(data, "__errors", { value: errors, enumerable: false });
  return data;
}

/**
 * Whether gh's own account is pinned in this process: by a token variable
 * set in it, whose token is one login's whoever switches gh. Else (an
 * older gh) it is gh's stored active login, which the person may switch at
 * any time.
 */
const pinned = (acct) => isTokenVar(acct.source) && !!process.env[acct.source];
/** Who a pinned gh's own account is, as GitHub said in this process: by host, variable and that variable's value (a digest of it, kept in memory only). */
const OWN_SEEN = new Map();
const ownKey = (acct) => `${acct.host}|${acct.source}|${createHash("sha256").update(process.env[acct.source] ?? "").digest("hex").slice(0, 16)}`;
/** Whether gh's own account is pinned in this process by its variable (for sync: another login heard is then this process's variable's, not gh switched). */
export const pinnedHere = (acct) => acct?.via === "gh" && pinned(acct);
/** An unpinned gh's own account in a batch of changes: the token gh gave at its first change, and who that is ({token, login}; null: gh gives none). */
const BATCH = new AsyncLocalStorage();
const batchKey = (acct) => `${acct.host}|${acct.source ?? ""}`;
/** Runs one batch of changes (an apply, a send from the page, an undo): an older gh's account is pinned to one token in it; the token is dropped when it ends. */
export const oneBatch = (fn) => BATCH.run({ pins: new Map() }, fn);
/** The token gh would send to a host now, asked as the call's own environment would (`gh auth token`, gh 2.17 and newer): {token, login: null}, or null (none, or an older gh). Never shown. */
async function gaveToken(acct) {
  const r = await start(["auth", "token", "--hostname", acct.host], { ms: 20 * 1000, env: { ...cleanEnv(), ...varsOf(acct), GH_HOST: acct.host } });
  const token = r.code === 0 ? r.stdout.trim() : "";
  return token && TOKEN.test(token) ? { token, login: null } : null;
}
/** What a read as gh's own account heard GitHub say of who that is (a sync's `viewer`): kept for the process only when the account is pinned. */
export function sawViewer(acct, login) {
  if (acct?.via === "gh" && pinned(acct) && typeof login === "string" && login) OWN_SEEN.set(ownKey(acct), login);
}
/** Who GitHub says the calls here go as (1 point). */
async function viewerNow() {
  const d = await graphql("query Viewer { viewer { login } }");
  return typeof d.viewer?.login === "string" && d.viewer.login ? d.viewer.login : null;
}
/**
 * Before a change as gh's own account: GitHub is asked who that is (1
 * point). Pinned by its variable: once in the process (a sync's answer
 * stands in for it). Else, in a batch: once, for the token the batch is
 * pinned to at its first change; with no token from gh (older than 2.17)
 * or outside a batch, before each change. Another login than the one the
 * project was read as: nothing is sent.
 */
async function sameAs(acct) {
  let now = null;
  if (pinned(acct)) {
    now = OWN_SEEN.get(ownKey(acct)) ?? null;
    if (!now) {
      now = await viewerNow();
      if (now) OWN_SEEN.set(ownKey(acct), now);
    }
  } else {
    const batch = BATCH.getStore();
    if (batch && !batch.pins.has(batchKey(acct))) batch.pins.set(batchKey(acct), await gaveToken(acct));
    const pin = batch?.pins.get(batchKey(acct)) ?? null;
    // With a pin, the question goes with the pinned token (run takes it), so its answer is that token's.
    if (pin && !pin.login) pin.login = await viewerNow();
    now = pin ? pin.login : await viewerNow();
  }
  if (!now || !acct.login || now.toLowerCase() !== acct.login.toLowerCase()) {
    throw new GhError("account", `gh goes as ${now ?? "no one"} on ${acct.host} now, and this project was read as ${acct.login ?? "no one"}: nothing was sent. Read the project again first (sync), then send it.`, { detail: { login: acct.login ?? null, host: acct.host, now } });
  }
}

/**
 * A failed GitHub Actions job's log, or null when GitHub has none (it keeps
 * logs 90 days; a job still running has none yet). First the failed step's
 * lines (`gh run view --log-failed`, each `job<TAB>step<TAB>time text`),
 * else the whole job's (`gh api …/logs`: newer gh answers it only with
 * --allow-escape-sequences, older gh has no such flag).
 */
export async function jobLog(repo, jobId) {
  const host = current()?.host ?? DOTCOM;
  const failed = await run(["run", "view", "--repo", host === DOTCOM ? repo : `${host}/${repo}`, "--job", String(jobId), "--log-failed"], { ms: 60 * 1000 });
  if (failed.code === 0 && failed.stdout.trim()) {
    return failed.stdout
      .split(/\r?\n/)
      .map((l) => {
        const parts = l.split("\t");
        return parts.length >= 3 ? parts.slice(2).join("\t") : l;
      })
      .join("\n");
  }
  const logs = `repos/${repo}/actions/jobs/${jobId}/logs`;
  for (const args of [["api", "--allow-escape-sequences", logs], ["api", logs]]) {
    const r = await run(args, { ms: 30 * 1000 });
    if (r.code === 0 && r.stdout.trim()) return r.stdout;
  }
  return null;
}

/** The GitHub repo of a folder as gh sees it: {host, repo: `owner/name`}, or null. */
export async function repoOf(cwd) {
  try {
    const r = await run(["repo", "view", "--json", "nameWithOwner,url"], { cwd, ms: 30 * 1000, bare: true });
    const v = r.code === 0 ? JSON.parse(r.stdout) : null;
    const name = v?.nameWithOwner;
    const host = /^https?:\/\/([^/]+)\//.exec(v?.url ?? "")?.[1]?.toLowerCase() ?? DOTCOM;
    return typeof name === "string" && /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(name) ? { host, repo: name } : null;
  } catch {
    return null;
  }
}

/**
 * gh's logins, as `gh auth status --json hosts` tells them (never a token):
 * {host: [{login, active, ok}]}. Asked without the token variables, so only
 * what gh keeps is told. `host`: that host only.
 */
export async function logins(host = null) {
  const r = await run(["auth", "status", "--json", "hosts", ...(host ? ["--hostname", host] : [])], { ms: 30 * 1000, bare: true });
  if (r.code !== 0 && OLD_GH.test(r.stderr)) throw new GhError("nogh", `This gh cannot list its logins (gh auth status --json is in gh ${GH_FOR_AS} and newer): --as needs gh ${GH_FOR_AS} or newer. Without --as, a project goes as gh's own account.`);
  let v = null;
  try {
    v = JSON.parse(r.stdout);
  } catch {
    v = null;
  }
  const out = {};
  for (const [h, list] of Object.entries(v?.hosts ?? {})) {
    if (!Array.isArray(list)) continue;
    out[h.toLowerCase()] = list.filter((a) => typeof a?.login === "string" && a.login).map((a) => ({ login: a.login, active: a.active === true, ok: a.state === "success" }));
  }
  return out;
}

/**
 * gh's own account on a host: the one gh goes as by itself, a token
 * variable of that host's sort included (asked with them and GH_HOST set to
 * that host: gh lists a host other than github.com that has only a
 * variable only then; the other sort's are left out). {login, source (gh's
 * tokenSource: a variable's name, or where gh keeps a login), ok, why};
 * null when gh has none there; {old: true} on a gh older than 2.81 (no
 * --json): then GitHub tells who. No login said: `why` "rejected" (GitHub
 * did not take the token) or "unreached" (gh could not ask). No token is
 * read or shown.
 */
export async function ownAccount(host) {
  const r = await start(["auth", "status", "--json", "hosts", "--hostname", host], { ms: 30 * 1000, env: { ...cleanEnv(), ...ownVars(host), GH_HOST: host } });
  if (r.code !== 0 && OLD_GH.test(r.stderr)) return { old: true };
  let v = null;
  try {
    v = JSON.parse(r.stdout);
  } catch {
    v = null;
  }
  for (const [h, list] of Object.entries(v?.hosts ?? {})) {
    if (h.toLowerCase() !== host || !Array.isArray(list)) continue;
    const a = list.find((x) => x?.active === true);
    if (!a) continue;
    const login = typeof a.login === "string" && a.login ? a.login : null;
    // No login said: GitHub did not take the token (401), or gh could not ask (no such host, a timeout): gh's words say which.
    const why = login ? null : typeof a.error === "string" && a.error && !/\b40[13]\b|Bad credentials|Unauthorized/i.test(a.error) ? "unreached" : "rejected";
    return { login, source: typeof a.tokenSource === "string" ? a.tokenSource : null, ok: a.state === "success", ...(why ? { why } : {}) };
  }
  return null;
}
