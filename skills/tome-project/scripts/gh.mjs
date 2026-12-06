// Every call to GitHub goes through `gh`, logged in as the person: this
// file starts it, reads its answer, and tells what went wrong in words a
// person can act on (no login, no `project` scope, the rate limit, a repo
// that is not there). It never stores or prints a token.
//
// Each call goes as a project's account (`as`): a host and a login gh has.
// Right before it, `gh auth token --hostname H --user L` gives that login's
// token, which is put in that one call's environment only (GH_TOKEN, or
// GH_ENTERPRISE_TOKEN on a GitHub Enterprise Server) with `--hostname H`;
// gh's own current account is never switched. No token: nothing is sent,
// and the person is told what to run. A call with no account is not sent.
//
// `$TOME_PROJECT_GH` names another gh (the tests' fake one): an executable,
// or a `.mjs` / `.js` file run with this Node.

import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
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

export const DOTCOM = "github.com";
/** github.com, GitHub Enterprise Cloud with data residency (`*.ghe.com`), or a GitHub Enterprise Server ("server"). */
export const hostKind = (host) => (host === DOTCOM ? "dotcom" : /\.ghe\.com$/i.test(host) ? "ghe-cloud" : "server");
/** The variable gh reads a host's token from: GitHub Enterprise Server has its own. */
export const tokenVar = (host) => (hostKind(host) === "server" ? "GH_ENTERPRISE_TOKEN" : "GH_TOKEN");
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
  if (!acct?.host || !acct?.login) throw new GhError("gh", "A call to GitHub had no account to go as: nothing was sent.");
  const token = await tokenOf(acct, env);
  const call = args[0] === "api" ? [...args, "--hostname", acct.host] : args;
  const r = await start(call, { input, cwd, ms, env: { ...env, GH_HOST: acct.host, [tokenVar(acct.host)]: token } });
  // Never kept anywhere: if gh ever said it back, it is cut out here.
  return { ...r, stdout: r.stdout.split(token).join("[token]"), stderr: r.stderr.split(token).join("[token]") };
}

/** The login's token on its host, for one call: nothing else holds it. None: a GhError, and nothing is sent. */
async function tokenOf(acct, env) {
  const r = await start(["auth", "token", "--hostname", acct.host, "--user", acct.login], { ms: 20 * 1000, env });
  const token = r.code === 0 ? r.stdout.trim() : "";
  if (!token || /\s/.test(token)) throw new GhError("auth", `gh has no login as ${acct.login} on ${acct.host}: nothing was sent. Run it once in a terminal:`, { fix: loginFix(acct.host), detail: { login: acct.login, host: acct.host } });
  return token;
}

function start(args, { input, cwd, ms, env }) {
  const [bin, ...pre] = command();
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, [...pre, ...args], { cwd, stdio: ["pipe", "pipe", "pipe"], env });
    } catch (e) {
      return reject(new GhError("nogh", `gh could not be started: ${e.message}`));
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
      reject(e.code === "ENOENT" ? new GhError("nogh", "gh is not installed: see https://cli.github.com", { fix: "brew install gh && gh auth login" }) : new GhError("gh", e.message));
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
  if (/gh auth login|not logged in|authentication required|HTTP 401|Bad credentials/i.test(said)) return new GhError("auth", "gh is not logged in to GitHub. Run it once in a terminal:", { fix: loginFix(host) });
  if (types.includes("NOT_FOUND") || /Could not resolve to a|HTTP 404|Not Found/i.test(said)) return new GhError("notfound", (errors.find((e) => e?.type === "NOT_FOUND")?.message ?? said.trim().split("\n")[0]) || "not found");
  const first = errors[0]?.message ?? said.trim().split("\n").find((l) => l.trim()) ?? "gh failed";
  return new GhError("gh", first.replace(/^gh: /, ""), { detail: said.trim().slice(0, 2000) });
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
  if (errors.some((e) => e?.type === "INSUFFICIENT_SCOPES")) throw failure(r.stderr, errors);
  const data = v?.data && typeof v.data === "object" ? v.data : null;
  const empty = !data || Object.entries(data).every(([k, x]) => k === "rateLimit" || k === "viewer" || x === null);
  if (empty && (errors.length || r.code !== 0)) throw failure(r.stderr, errors);
  if (!data) throw failure(r.stderr || "gh gave no answer", errors);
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
    if (!r.timedOut && TURNED_DOWN.test(r.stderr)) throw failure(r.stderr);
    throw new GhError("lost", r.timedOut ? "No answer came from GitHub in time: it may or may not have been made." : "No answer came from GitHub: it may or may not have been made.", { detail: r.stderr.trim().slice(0, 2000) || null });
  }
  const errors = Array.isArray(v.errors) ? v.errors : [];
  const data = v.data && typeof v.data === "object" ? v.data : null;
  if (!data || Object.values(data).every((x) => x === null)) {
    // An error that says it was turned down: nothing was made. Any other may come after it was made: the same as no answer.
    if (errors.length && errors.every(refusedSurely)) throw failure(r.stderr, errors);
    if (!errors.length && TURNED_DOWN.test(r.stderr)) throw failure(r.stderr);
    const said = errors.map((e) => e?.message).filter(Boolean).join("; ") || r.stderr.trim().split("\n")[0] || "an error with no words";
    throw new GhError("lost", `GitHub answered with an error that does not say whether it was made (${said}): it may or may not have been made.`, { detail: JSON.stringify(errors).slice(0, 2000) });
  }
  if (errors.length) Object.defineProperty(data, "__errors", { value: errors, enumerable: false });
  return data;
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
