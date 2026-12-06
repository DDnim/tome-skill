// What the page's Changes panel works out, apart from the page (node's tests
// read it too): which proposals are checked, how each is shown (everything
// that changes what is sent is on it), an edited text's lines changed or
// not, and why one waits or was not sent, in the page's own words.
//
// A proposal is checked only at the rev the person has seen: one that comes
// while Changes is open is "new", and one the agent changed since the person
// saw it is "revised"; neither is checked until the person checks it. A new
// one stays new when Changes is closed and opened again: only their check
// makes it seen.

import { statusText } from "./updates.js";

export const SENDABLE = ["waiting", "failed", "unsure"];
export const canSend = (x) => SENDABLE.includes(x.state) && !x.stale;
/** Seconds until an unclear one may be applied again (its last try may still land on GitHub till then); 0: now. */
export const retryIn = (x, at = Date.now()) => (x.retryAt ? Math.max(0, Math.ceil((Date.parse(x.retryAt) - at) / 1000)) : 0);

/** Seen at no rev: it came while Changes was open. No rev is ever this. */
const NEW = "";

/** When Changes opens: what waits and was never seen is seen now, at its rev (and so checked); one seen at another rev stays revised, and one kept as new stays new. */
export function lookAt(list, seen) {
  for (const x of list) if (canSend(x) && !seen.has(x.id)) seen.set(x.id, x.rev);
}

/** While Changes is open: what waits and was never seen came just now. It is kept as new, so that closing Changes and opening it again does not check it. */
export function arrive(list, seen) {
  for (const x of list) if (canSend(x) && !seen.has(x.id)) seen.set(x.id, NEW);
}

/** "new" (came while Changes was open), "revised" (changed since the person saw it), or null. */
export function freshness(x, seen) {
  if (!canSend(x)) return null;
  if (!seen.has(x.id) || seen.get(x.id) === NEW) return "new";
  return seen.get(x.id) === x.rev ? null : "revised";
}

/**
 * Whether it is checked: only at the rev the person saw; then as they set
 * it, or else one that waits is checked, and one GitHub turned down or with
 * no clear answer is not.
 */
export function checked(x, { check, seen }) {
  if (!canSend(x) || retryIn(x) > 0 || seen.get(x.id) !== x.rev) return false;
  return check.has(x.id) ? check.get(x.id) : x.state === "waiting";
}

/** The person checks it (or leaves it out): what they see now is what they check. */
export function setChecked(x, on, { check, seen }) {
  seen.set(x.id, x.rev);
  check.set(x.id, on);
}

/** ⇧⌘↵ applies the checked proposals only with Changes open and none of the page's text boxes taking the keys (there they send the pending comments). */
export const appliesOnKeys = ({ inField, changesOpen, waiting }) => !inField && changesOpen && waiting > 0;

/**
 * An edited text, line by line: [{t: "=" | "-" | "+", s}], the lines both
 * have in order kept ("="). Long texts that differ in the middle are compared
 * there only; past a size, the middle is shown as taken out and put in.
 */
export function lineDiff(a, b) {
  const x = String(a ?? "").replace(/\r\n?/g, "\n").split("\n");
  const y = String(b ?? "").replace(/\r\n?/g, "\n").split("\n");
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const mx = x.slice(head, x.length - tail);
  const my = y.slice(head, y.length - tail);
  const out = x.slice(0, head).map((s) => ({ t: "=", s }));
  if (mx.length * my.length > 250000) {
    out.push(...mx.map((s) => ({ t: "-", s })), ...my.map((s) => ({ t: "+", s })));
  } else {
    // The longest run of lines both keep, then the walk through it.
    const L = Array.from({ length: mx.length + 1 }, () => new Uint32Array(my.length + 1));
    for (let i = mx.length - 1; i >= 0; i--) for (let j = my.length - 1; j >= 0; j--) L[i][j] = mx[i] === my[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0;
    let j = 0;
    while (i < mx.length && j < my.length) {
      if (mx[i] === my[j]) {
        out.push({ t: "=", s: mx[i] });
        i++;
        j++;
      } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: "-", s: mx[i++] });
      else out.push({ t: "+", s: my[j++] });
    }
    while (i < mx.length) out.push({ t: "-", s: mx[i++] });
    while (j < my.length) out.push({ t: "+", s: my[j++] });
  }
  out.push(...x.slice(x.length - tail).map((s) => ({ t: "=", s })));
  return out;
}

/** The diff to show: changed lines with `context` lines around them; a longer run of kept lines is one {t: "…", n}. */
export function diffRows(diff, context = 2) {
  const near = diff.map((d, i) => d.t !== "=" || diff.slice(Math.max(0, i - context), i + context + 1).some((e) => e.t !== "="));
  const out = [];
  for (let i = 0; i < diff.length; i++) {
    if (near[i]) {
      out.push(diff[i]);
      continue;
    }
    let n = 0;
    while (i + n < diff.length && !near[i + n]) n++;
    out.push({ t: "…", n });
    i += n - 1;
  }
  return out;
}

/** Why it is proposed and not sent at once, in the page's words (`reason` from the server); null when it is said in the person's name (it always waits). */
export function reasonText(x, t) {
  const r = x.reason;
  if (!r) return null;
  if (r.code === "not-pointed") return t("Comment {n} does not point at this item, so it waits for you", { n: r.comment });
  if (r.code === "chat-many") return t("Said in the chat: {count} items at once, more than {max}, so they wait for you", { count: r.count, max: r.max });
  if (r.code === "waits-new") return t("It waits for a new issue proposed with it");
  if (r.code === "about-proposal") return t("Comment {n} is on proposal {id} and points at no item, so this waits for you", { n: r.comment, id: r.proposal });
  return null;
}

/**
 * Why it was not sent, or what came of sending it, in the page's words:
 * {kind: "github" (GitHub turned it down, in its words) | "held" (not sent:
 * a check here) | "unsure" | "changed" | "wait", text}, or null. What GitHub
 * said is GitHub's own words; the rest is the page's.
 */
export function problemText(x, t) {
  const p = x.problem;
  if (!p) {
    if (x.state === "unsure" && retryIn(x) > 0) return { kind: "unsure", text: t("No clear answer came from GitHub, and it may still be answering: it is looked for, and can be applied again, in {n} s.", { n: retryIn(x) }), retry: true };
    if (x.state === "failed" && x.error) return { kind: "github", text: t("GitHub turned it down: {words}", { words: x.error }) };
    if (x.state === "unsure") return { kind: "unsure", text: t("No clear answer came from GitHub, so it may or may not be there. Apply looks for it there first and never sends it twice.") };
    return null;
  }
  if (p.by === "github") return { kind: "github", text: t("GitHub turned it down: {words}", { words: x.error ?? "" }) };
  if (p.by === "check") {
    const said = {
      stale: () => t("Not sent: it was edited on GitHub after this was proposed. Ask the agent to propose it again from the text it has now (C on it)."),
      gone: () => t("Not sent: what it is on is not on GitHub any more."),
      archived: () => t("Not sent: the repo is archived now, and GitHub lets nothing be written there."),
      missing: () => t("Not sent: a label, milestone, type or person it names is not there any more."),
      unread: () => t("Not sent: GitHub could not be read to check it first. Apply again in a while."),
      host: () => t("Not sent: this GitHub does not have what it needs (see Review)."),
      account: () => t("Not sent: gh goes as {login} now, not as the login this project was read as. Press R to read it again, then apply.", { login: p.now ?? "?" }),
    }[p.code];
    return { kind: "held", text: said ? said() : t("Not sent: a check before sending turned it down.") };
  }
  if (x.state === "unsure" && retryIn(x) > 0) return { kind: "unsure", text: t("No clear answer came from GitHub, and it may still be answering: it is looked for, and can be applied again, in {n} s.", { n: retryIn(x) }), retry: true };
  if (p.by === "lost" && p.code === "look-failed") return { kind: "unsure", text: t("Not sent again: GitHub could not be read to look for the first one. Apply again in a while.") };
  if (p.by === "lost" && p.code === "too-far") return { kind: "unsure", text: t("Not sent again: so many were made there since its last try that it could not be looked for far enough back. Look on GitHub: if it is there, leave this out (×); if not, ask the agent to propose it again.") };
  if (p.by === "lost" && p.code === "account") return { kind: "unsure", text: t("Not sent again: its unclear try went as {was}, and the project goes as {now} now; it was not found among {was}'s. Look on GitHub: if it is there, leave this out (×); if not, ask the agent to propose it again.", { was: p.was ?? "?", now: p.now ?? "?" }) };
  if (p.by === "lost" && p.code === "not-found") return { kind: "unsure", text: t("No clear answer came from GitHub. It was looked for there and is not there so far: apply it again to send it (it is looked for once more first).") };
  if (p.by === "lost") return { kind: "unsure", text: t("No clear answer came from GitHub, so it may or may not be there. Apply looks for it there first and never sends it twice.") };
  if (p.by === "changed") return { kind: "changed", text: t("It changed after you looked at it: read it again, then apply.") };
  if (p.by === "wait") return { kind: "wait", text: p.on ? t("Not sent: it waits for {id}, which was not made.", { id: p.on }) : t("Not sent: it waits for a new issue that was not made.") };
  return null;
}

/** What each kind said in the person's name is called on its head. */
const KIND_WORD = { comment: (t) => t("Comment on"), "new-issue": (t) => t("New issue in"), edit: (t) => t("Edit"), draft: (t) => t("New draft"), "draft-edit": (t) => t("Edit the draft"), "draft-to-issue": (t) => t("Turn the draft into an issue of"), "status-update": (t) => t("Status update of the Project") };
export const SAID_KINDS = Object.keys(KIND_WORD);

/**
 * A proposal's head: what it does and on what. A new issue, or a draft made
 * an issue, names its repo whole (owner and name): where it goes. `refOf`:
 * an item's key in the page's words (#12, app#12, Draft).
 */
export function proposalHead(x, { esc, t, refOf }) {
  const code = (s) => `<code>${esc(s)}</code>`;
  const repo = x.content?.repo;
  if (SAID_KINDS.includes(x.do)) {
    const target = x.do === "new-issue" || x.do === "draft-to-issue" ? (repo ? code(repo) : "") : x.target?.key ? code(refOf(x.target.key)) : "";
    return `<b>${esc(KIND_WORD[x.do](t))}</b>${target}${x.target?.key && x.target.title ? `<span class="pt">${esc(x.target.title)}</span>` : ""}`;
  }
  const target = x.target?.key ? code(refOf(x.target.key)) : repo ? code(repo) : "";
  return `${target}<span>${esc(x.what.split(" · ").slice(1).join(" · ") || x.what)}</span>`;
}

/** A proposal whole as it will be sent: a comment's words, a new issue's or draft's title, description and all it sets, an edit's title beside the new one and its description's lines. */
export function proposalBody(x, { esc, t, refOf }) {
  const c = x.content ?? {};
  const refWordOf = (v) => (v && typeof v === "object" ? t("the new issue {id}", { id: v.proposal }) : refOf(String(v)));
  const quote = (s2) => `<blockquote>${esc(s2)}</blockquote>`;
  const chip = (s2) => `<span class="chip">${esc(s2)}</span>`;
  if (x.do === "comment") return quote(c.body);
  if (x.do === "status-update") {
    // Its status, start and target as GitHub will show them, then its words.
    const facts = [chip(statusText(c.status, t)), c.start ? chip(t("start {date}", { date: c.start })) : "", c.target ? chip(t("target {date}", { date: c.target })) : ""].filter(Boolean);
    return `<div class="pf">${facts.join("")}</div>${quote(c.body)}`;
  }
  if (x.do === "new-issue" || x.do === "draft") {
    const facts = [
      ...(c.labels ?? []).map(chip),
      ...(c.assignees ?? []).map((a) => chip(`@${a}`)),
      c.milestone ? `<span class="chip"><i class="ic flag" aria-hidden="true"></i>${esc(c.milestone)}</span>` : "",
      c.type ? chip(c.type) : "",
      c.parent ? chip(t("under {ref}", { ref: refWordOf(c.parent) })) : "",
      ...(c.blockedBy ?? []).map((b) => chip(t("blocked by {ref}", { ref: refWordOf(b) }))),
      c.project ? chip(t("in the Project")) : "",
      ...Object.entries(c.fields ?? {}).map(([k, v]) => chip(`${k}: ${v}`)),
    ].filter(Boolean);
    return `<div class="nt">${esc(c.title)}</div>${c.body ? quote(c.body) : ""}${facts.length ? `<div class="pf">${facts.join("")}</div>` : ""}`;
  }
  if (x.do === "edit" || x.do === "draft-edit") {
    // The title now beside the new one; the description as the lines it takes out and puts in, with a few kept around them.
    let out = "";
    if ("title" in c) out += `<div class="vs"><div class="pwas"><small>${esc(t("Title now"))}</small><div class="tx">${esc(c.before?.title ?? "")}</div></div><div class="pnew"><small>${esc(t("New title"))}</small><div class="tx">${esc(c.title)}</div></div></div>`;
    if ("body" in c) {
      const d = lineDiff(c.before?.body ?? "", c.body);
      const plus = d.filter((r) => r.t === "+").length;
      const minus = d.filter((r) => r.t === "-").length;
      const rows = diffRows(d).map((r) => (r.t === "…" ? `<div class="dl skip">${esc(t("{n} lines as they are", { n: r.n }))}</div>` : `<div class="dl${r.t === "+" ? " add" : r.t === "-" ? " del" : ""}"><i aria-hidden="true">${r.t === "=" ? "" : r.t === "+" ? "+" : "−"}</i><span>${esc(r.s)}</span></div>`));
      out += `<div class="pdiff"><small>${esc(t("Description: {minus} lines out, {plus} in", { minus, plus }))}</small><div class="dls">${rows.join("")}</div></div>`;
    }
    return out;
  }
  return "";
}

/** A group's head in Changes: the comment's number and what the person said in it, or the chat. Escaped here: all of it is text. */
export function groupHead(g, { esc, t }) {
  const first = g[0];
  if (first.for === "chat" || !first.for?.thread) return `<span class="chip">${esc(t("Said in the chat"))}</span>`;
  const said = g.find((x) => x.said)?.said ?? "";
  return `<span class="pin">${esc(first.for.n ?? "")}</span><span class="q">${esc(said)}</span>`;
}
