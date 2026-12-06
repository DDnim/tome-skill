// What the page works out for the person's marks and for what cannot be
// taken back, apart from the page (node's tests read it too): what a key's
// picker offers on some items and what choosing an option marks; a mark's
// words on a row; the entries of Comments' "Not sent yet" (an item's marks
// with what the person wrote on it); what a button that cannot be taken back
// shows before its second click; and why something was not done, in the
// page's own words (the server gives codes, never its English).

/** The states of a mark not sent yet. */
export const OPEN = ["waiting", "queued", "sending", "failed", "unsure"];
export const SENDABLE = ["waiting", "failed", "unsure"];
const ci = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
const uniq = (xs) => xs.filter((x, i) => xs.findIndex((y) => ci(x, y)) === i);
/** Seconds until an unclear one may be sent again; 0: now. */
export const waitIn = (x, at = Date.now()) => (x.retryAt ? Math.max(0, Math.ceil((Date.parse(x.retryAt) - at) / 1000)) : 0);

/** An item's marks not sent yet. */
export const marksOn = (marks, key) => (marks ?? []).filter((m) => m.item === key && OPEN.includes(m.state));

/** A mark in a few words, a chip each: "+ bug", "− docs", "+ @hubot", "→ v0.3", "close · duplicate of #41", "reopen", "Status → Ready". */
export function markWords(m, { t, refOf }) {
  const op = m.op ?? {};
  if (op.do === "label") return [...op.add.map((x) => `+ ${x}`), ...op.remove.map((x) => `− ${x}`)];
  if (op.do === "assignee") return [...op.add.map((x) => `+ @${x}`), ...op.remove.map((x) => `− @${x}`)];
  if (op.do === "milestone") return [op.to ? `→ ${op.to}` : t("→ no milestone")];
  if (op.do === "reopen") return [t("reopen")];
  if (op.do === "close") {
    if (op.reason === "duplicate") return [t("close · duplicate of {ref}", { ref: refOf(op.duplicateOf) })];
    if (op.reason === "not_planned") return [t("close · not planned")];
    return [t("close")];
  }
  if (op.do === "field") return [op.to === null ? t("{field} → none", { field: op.field }) : `${op.field} → ${op.to}`];
  return [m.what ?? ""];
}

/** The items a key acts on: the checked ones, else the chosen one. */
export const targetsOf = (checked, sel) => (checked.size ? [...checked] : sel ? [sel] : []);

/**
 * Where each name stands on the items after their marks: "on" (all have
 * it), "off" (none), "mixed". `has(item)`: the names it has on GitHub;
 * `slot`: the kind ("label" | "assignee").
 */
function stand(items, marks, slot, has, name) {
  let on = 0;
  let marked = { add: 0, remove: 0 };
  for (const i of items) {
    const m = marksOn(marks, i.key).find((x) => x.do === slot);
    const add = (m?.op.add ?? []).some((x) => ci(x, name));
    const remove = (m?.op.remove ?? []).some((x) => ci(x, name));
    if (add) marked.add++;
    if (remove) marked.remove++;
    if ((has(i).some((x) => ci(x, name)) && !remove) || add) on++;
  }
  return { now: on === items.length ? "on" : on === 0 ? "off" : "mixed", marked };
}

/**
 * What choosing a name of a many-name picker (labels, assignees) marks:
 * "add", "remove", or null (as it is on GitHub). Off → add; on → remove;
 * off by the person's marks → as it is; some of them → add first.
 */
export function toggleTo({ now, marked }) {
  if (now === "mixed") return "add";
  if (now === "on") return "remove";
  return marked.remove > 0 ? null : "add";
}

const loginOf = (a) => (typeof a === "string" ? a : a?.login ?? "");

/**
 * The picker a key opens on `items` (the project's item objects): {kind,
 * multi, title, options: [{value, label, sub?, now?, color?}], step}. kind:
 * "label" (L), "milestone" (M), "assignee" (A), "close" (E), "field" (S:
 * the Status; ⇧S: `field` chosen, or the fields first), "duplicate" (the
 * issue a duplicate is of). `p`: the project as the server gave it.
 */
export function pickerFor(kind, { items, p, marks, t, refOf, field = null, extra = [] }) {
  const repos = uniq(items.map((i) => i.repo).filter(Boolean));
  const facts = (r) => p.repoFacts?.[r] ?? {};
  if (kind === "label") {
    const names = new Map();
    for (const r of repos) for (const l of facts(r).labels ?? []) if (![...names.keys()].some((x) => ci(x, l.name))) names.set(l.name, l.color);
    const options = [...names].map(([name, color]) => {
      const s = stand(items, marks, "label", (i) => i.labels ?? [], name);
      const missing = repos.filter((r) => !(facts(r).labels ?? []).some((l) => ci(l.name, name)));
      return { value: name, label: name, color, now: s.now, to: toggleTo(s), ...(missing.length ? { sub: t("not in {repos}", { repos: missing.map((r) => r.split("/")[1]).join(", ") }) } : {}) };
    });
    return { kind, multi: true, title: t("Labels"), options };
  }
  if (kind === "assignee") {
    const seen = uniq([p.viewer, ...(p.items ?? []).flatMap((i) => (i.assignees ?? []).map(loginOf)), ...extra].filter((x) => x && !/\[bot\]$/.test(x)));
    const options = seen.map((login) => {
      const s = stand(items, marks, "assignee", (i) => (i.assignees ?? []).map(loginOf), login);
      return { value: login, label: `@${login}`, now: s.now, to: toggleTo(s), ...(login === p.viewer ? { sub: t("you") } : {}) };
    });
    return { kind, multi: true, title: t("Assignees"), options };
  }
  const after = (i, slot, get) => {
    const m = marksOn(marks, i.key).find((x) => x.slot === slot);
    return m ? get(m.op) : undefined;
  };
  if (kind === "milestone") {
    const titles = uniq(repos.flatMap((r) => (facts(r).milestones ?? []).map((m) => m.title)));
    const now = items.map((i) => after(i, "milestone", (op) => op.to) ?? i.milestone ?? null);
    const same = now.every((x) => x === now[0]) ? now[0] : undefined;
    const options = [...titles.map((title) => {
      const where = repos.filter((r) => (facts(r).milestones ?? []).some((m) => m.title === title));
      const due = repos.map((r) => (facts(r).milestones ?? []).find((m) => m.title === title)?.dueOn).find(Boolean);
      return { value: title, label: title, now: same === title ? "on" : "off", ...(where.length < repos.length ? { sub: t("not in {repos}", { repos: repos.filter((r) => !where.includes(r)).map((r) => r.split("/")[1]).join(", ") }) } : due ? { sub: t("due {date}", { date: due.slice(0, 10) }) } : {}) };
    }), { value: null, label: t("No milestone"), now: same === null ? "on" : "off" }];
    if (items.some((i) => marksOn(marks, i.key).some((m) => m.slot === "milestone"))) options.push({ value: "", clear: true, label: t("Take the mark back") });
    return { kind, multi: false, title: t("Milestone"), options };
  }
  if (kind === "close") {
    const open = items.filter((i) => i.state === "open");
    const options = [];
    if (open.length) {
      options.push({ value: "completed", label: t("Close as completed") });
      if (open.some((i) => i.kind === "issue")) options.push({ value: "not_planned", label: t("Close as not planned") }, { value: "duplicate", label: t("Close as a duplicate of…"), next: true });
    }
    if (open.length < items.length) options.push({ value: "reopen", label: t("Reopen") });
    if (items.some((i) => marksOn(marks, i.key).some((m) => m.slot === "close"))) options.push({ value: "", clear: true, label: t("Take the mark back") });
    return { kind, multi: false, title: open.length ? t("Close") : t("Reopen"), options };
  }
  if (kind === "duplicate") {
    const keys = new Set(items.map((i) => i.key));
    const options = (p.items ?? [])
      .filter((i) => i.kind === "issue" && !keys.has(i.key))
      .sort((a, b) => (a.state === "open") === (b.state === "open") ? (b.number ?? 0) - (a.number ?? 0) : a.state === "open" ? -1 : 1)
      .map((i) => ({ value: i.key, label: `${refOf(i.key)} ${i.title}`, ...(i.state !== "open" ? { sub: t("closed") } : {}) }));
    return { kind, multi: false, title: t("A duplicate of"), options };
  }
  if (kind === "field") {
    const fields = (p.project?.fields ?? []).filter((f) => ["single", "iteration"].includes(f.type));
    if (!field) return { kind: "fields", multi: false, title: t("Which field"), options: fields.map((f) => ({ value: f.name, label: f.name, next: true, sub: f.type === "iteration" ? t("iteration") : "" })) };
    const f = fields.find((x) => x.name === field);
    if (!f) return { kind, multi: false, title: field, options: [] };
    const values = f.type === "single" ? f.options.map((o) => o.name) : (f.iterations ?? []).filter((x) => !x.done).map((x) => x.title);
    const now = items.map((i) => after(i, `field:${f.name}`, (op) => op.to) ?? i.fields?.[f.name] ?? null);
    const same = now.every((x) => x === now[0]) ? now[0] : undefined;
    const options = [...values.map((v) => ({ value: v, label: v, now: same === v ? "on" : "off" })), { value: null, label: t("No {field}", { field: f.name }), now: same === null ? "on" : "off" }];
    if (items.some((i) => marksOn(marks, i.key).some((m) => m.slot === `field:${f.name}`))) options.push({ value: "", clear: true, label: t("Take the mark back") });
    return { kind, multi: false, title: f.name, field: f.name, options };
  }
  return { kind, multi: false, title: "", options: [] };
}

/** The options a filter's words keep: each word in the label or its sub, any case. */
export function filterOptions(options, text) {
  const words = String(text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return options;
  return options.filter((o) => words.every((w) => `${o.label} ${o.sub ?? ""}`.toLowerCase().includes(w.replace(/^@/, ""))));
}

/**
 * The request a picked option makes (POST /api/marks/set), or {next} (it
 * opens the next step: a duplicate's issue, a field's values), or null.
 */
export function markRequest(picker, option, keys) {
  if (!option) return null;
  if (option.next) return { next: picker.kind === "fields" ? { kind: "field", field: option.value } : { kind: "duplicate" } };
  const items = keys;
  if (picker.kind === "label" || picker.kind === "assignee") return { items, kind: picker.kind, name: option.value, to: option.to ?? null };
  if (picker.kind === "milestone") return option.clear ? { items, kind: "milestone", clear: true } : { items, kind: "milestone", to: option.value };
  if (picker.kind === "close") {
    if (option.clear) return { items, kind: "close", clear: true };
    if (option.value === "reopen") return { items, kind: "reopen" };
    return { items, kind: "close", reason: option.value };
  }
  if (picker.kind === "duplicate") return { items, kind: "close", reason: "duplicate", duplicateOf: option.value };
  if (picker.kind === "field") return option.clear ? { items, kind: "field", field: picker.field, clear: true } : { items, kind: "field", field: picker.field, to: option.value };
  return null;
}

/**
 * Comments' "Not sent yet": an entry an item with marks, holding what the
 * person wrote on that item alone too; then the rest of their pending
 * comments, each an entry. [{key, marks, threads}] or [{thread}], in the
 * order they were made.
 */
export function pendingEntries(threads, marks) {
  const onOne = (x) => !x.anchor?.part && !x.anchor?.group && !x.anchor?.proposal && x.anchor?.items?.length === 1;
  const byItem = new Map();
  for (const m of (marks ?? []).filter((x) => OPEN.includes(x.state))) {
    if (!byItem.has(m.item)) byItem.set(m.item, { key: m.item, marks: [], threads: [], at: m.at });
    byItem.get(m.item).marks.push(m);
  }
  const out = [];
  for (const x of threads) {
    const key = onOne(x) ? x.anchor.items[0].key : null;
    if (key && byItem.has(key)) byItem.get(key).threads.push(x);
    else out.push({ thread: x, at: x.messages?.[0]?.at ?? "" });
  }
  return [...out, ...byItem.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** The marks Send all sends, with the revs shown: not being sent, and not an unclear one whose last try may still land. */
export const sendableMarks = (marks) => (marks ?? []).filter((m) => SENDABLE.includes(m.state) && waitIn(m) === 0).map((m) => ({ id: m.id, rev: m.rev }));

/** Why a mark was not sent, or what will turn it down, in the page's words; null when nothing is wrong. */
export function markProblem(m, t) {
  const p = m.problem;
  if (m.state === "unsure" && waitIn(m) > 0) return t("No clear answer came from GitHub: it can be sent again in {n} s (it is read first, and not sent twice).", { n: waitIn(m) });
  if (p?.by === "check" || (!p && m.warn)) {
    const code = p?.code ?? m.warn;
    const said = {
      missing: () => t("Not in this item's repo: a label or milestone of that name is not there."),
      archived: () => t("The repo is archived: GitHub lets nothing change its issues and pull requests."),
      gone: () => t("The item is not on GitHub any more."),
      "not-applicable": () => t("This kind of change does not apply to this item."),
      "not-in-project": () => t("The item is not in the Project."),
      changed: () => t("It changed on GitHub after you saw it: not sent over that. Look again, then mark it again."),
    }[code];
    return said ? said() : t("Not sent: a check before sending turned it down.");
  }
  if (p?.by === "github") return t("GitHub turned it down: {words}", { words: m.error ?? "" });
  if (p?.by === "changed") return t("It changed after you looked at it: read it again, then send it.");
  if (p?.by === "lost" || m.state === "unsure") return t("No clear answer came from GitHub. Send it again: it is read first, and nothing is sent twice.");
  return null;
}

/** Why the server did not mark an item (a key on items the kind cannot be on). */
export function markRefused(code, t) {
  return (
    {
      draft: () => t("a draft takes only the Project's fields"),
      "not-in-project": () => t("not in the Project"),
      "no-project": () => t("not a GitHub Project"),
      sending: () => t("its mark is being sent"),
      gone: () => t("not in this project any more"),
      changed: () => t("its Status changed since you read it"),
      marked: () => t("you marked its Status already"),
      "no-option": () => t("the Project has no such option"),
    }[code]?.() ?? code
  );
}

// ---- what cannot be taken back ----

/** Why its button does not send it now, in the page's words: a fact read from GitHub, or a check right before sending. */
export function ownWhy(code, t, kind = null) {
  return (
    {
      gone: () => t("It is not on GitHub any more."),
      merged: () => t("It is merged already."),
      closed: () => t("It is closed."),
      archived: () => t("Its repo is archived."),
      "archived-to": () => t("The repo it would go to is archived."),
      draft: () => t("It is a draft: mark it ready for review on GitHub first."),
      permission: () => t("gh's login may not do this there."),
      protected: () => t("GitHub does not let this branch be deleted from here (it is protected, or gh's login may not)."),
      "tip-ahead": () => t("Commits came on the branch after the pull request was closed: GitHub does not let it be deleted from here."),
      "in-use": () => t("Open pull requests still use this branch: GitHub does not let it be deleted from here. Merge or close them first."),
      conflicts: () => t("It has conflicts with its base branch."),
      unknown: () => t("GitHub is still working out whether it merges: read it again in a moment."),
      method: () => t("The repo does not allow that way of merging."),
      open: () => t("The pull request is open: its branch is deleted after it is merged or closed."),
      "cross-repo": () => t("Its branch is in another repo (a fork)."),
      "branch-gone": () => t("Its branch is gone already."),
      "no-repo": () => t("There is no such repo, or gh's login may not see it."),
      "same-repo": () => t("It is in that repo already."),
      "other-owner": () => t("GitHub moves an issue only to a repo of the same owner."),
      own: () => t("Your own pull request takes only a comment review."),
      "head-moved": () => (kind === "review" ? t("New commits came since you read it: read it again, and see what you review now.") : t("New commits came since you read it: read it again, and see what it merges now.")),
      "base-moved": () => t("Its base branch was changed since you read it: read it again, and see where it merges now."),
      "tip-moved": () => t("New commits came on the branch since you read it: read it again, and see what is deleted now."),
    }[code]?.() ?? t("Not sent: a check before sending turned it down.")
  );
}

const short = (oid) => String(oid ?? "").slice(0, 7);
const EVENT_WORD = { comment: (t) => t("comment"), approve: (t) => t("approve"), "request-changes": (t) => t("request changes") };
const METHOD_WORD = { merge: (t) => t("merge commit"), squash: (t) => t("squash"), rebase: (t) => t("rebase") };
export const methodWord = (m, t) => METHOD_WORD[m]?.(t) ?? m ?? "";

/** Its first button, before the facts are read: "Merge #60…". */
export function ownOpenWord(x, { t, refOf }) {
  const ref = refOf(x.content?.item ?? x.target?.key ?? "");
  return (
    {
      merge: () => t("Merge {ref}…", { ref }),
      "delete-branch": () => t("Delete the branch of {ref}…", { ref }),
      transfer: () => t("Move {ref} to {repo}…", { ref, repo: x.content?.to ?? "" }),
      "delete-issue": () => t("Delete {ref}…", { ref }),
      review: () => t("Review {ref}…", { ref }),
    }[x.do]?.() ?? x.what
  );
}

/** Its second button, what it sends, as the facts read: "Merge #60 into main (squash)". */
export function ownSendWord(x, f, { t, refOf, method = null }) {
  const ref = refOf(x.content?.item ?? "");
  if (x.do === "merge") return t("Merge {ref} into {base} ({method})", { ref, base: f.base ?? "", method: methodWord(method ?? f.method, t) });
  if (x.do === "delete-branch") return t("Delete the branch {branch}", { branch: f.branch ?? "" });
  if (x.do === "transfer") return t("Move {ref} to {repo} for good", { ref, repo: f.to ?? "" });
  if (x.do === "delete-issue") return t("Delete {ref} for good", { ref });
  if (x.do === "review") return t("Send the review: {event}", { event: EVENT_WORD[f.event]?.(t) ?? f.event ?? "" });
  return x.what;
}

/**
 * The facts its button shows, read from GitHub just now: [{k, v, bad?, long?}]
 * (`bad`: shown red; it does not stop the button; `long`: text kept as it is
 * written). Escaping is the page's.
 */
export function ownFacts(x, f, { t }) {
  const out = [];
  const row = (k, v, bad = false) => out.push({ k, v, bad });
  if (x.do === "merge") {
    row(t("Into"), f.base ?? "");
    row(t("Head commit"), short(f.headOid));
    const checks = { success: t("passed"), failure: t("failing"), error: t("failing"), pending: t("running"), expected: t("running") }[f.checks] ?? t("none");
    row(t("Checks"), checks, f.checks === "failure" || f.checks === "error");
    const review = { APPROVED: t("approved"), CHANGES_REQUESTED: t("changes requested"), REVIEW_REQUIRED: t("review required") }[f.review] ?? t("no review asked");
    row(t("Review decision"), review, f.review === "CHANGES_REQUESTED" || f.review === "REVIEW_REQUIRED");
    row(t("Conflicts"), f.mergeable === "CONFLICTING" ? t("yes") : f.mergeable === "MERGEABLE" ? t("none") : t("not known yet"), f.mergeable === "CONFLICTING");
    row(t("Its branch after"), f.deleteBranch ? t("deleted (the repo's setting)") : t("kept"));
  } else if (x.do === "delete-branch") {
    const refs = (ns) => ns.map((n) => `#${n}`).join(", ");
    row(t("Branch"), f.branch ?? "");
    if (f.tipOid) row(t("Its last commit"), short(f.tipOid), Boolean(f.prHeadOid && f.tipOid !== f.prHeadOid));
    row(t("Its pull request"), f.state === "merged" ? t("merged") : f.state === "closed" ? t("closed") : t("open"));
    if (f.headOf?.length) row(t("Open pull requests from it"), refs(f.headOf), true);
    if (f.baseOf?.length) row(t("Open pull requests into it"), refs(f.baseOf), true);
  } else if (x.do === "transfer") {
    row(t("From"), f.from ?? "");
    row(t("To"), f.to ?? "");
    if (f.lost?.length) row(t("Labels lost there"), f.lost.join(", "), true);
    if (f.made?.length) row(t("Labels made there"), f.made.join(", "));
  } else if (x.do === "delete-issue") {
    row(t("Title"), f.title ?? "");
    row(t("Comments"), String(f.comments ?? 0), (f.comments ?? 0) > 0);
    row(t("Sub-issues"), String(f.subIssues ?? 0), (f.subIssues ?? 0) > 0);
  } else if (x.do === "review") {
    row(t("Kind"), EVENT_WORD[f.event]?.(t) ?? f.event ?? "");
    row(t("Head commit"), short(f.headOid));
    // The words sent: these, read with its rev, not the list's (which may be older or newer).
    if (f.body) out.push({ k: t("Words"), v: f.body, bad: false, long: true });
  }
  return out;
}

/**
 * The second click's request: its rev and what the facts showed (a merge's
 * head commit and base branch, a review's head commit, a branch's last
 * commit), which the server sends it over only if they are still so; and
 * what the person chose on it (a way of merging, labels made there).
 */
export function confirmBody(x, data, { method = null, create = null } = {}) {
  const f = data?.facts ?? {};
  return {
    proposal: x.id,
    rev: data?.rev ?? null,
    ...((x.do === "merge" || x.do === "review") && f.headOid ? { expectedHeadOid: f.headOid } : {}),
    ...(x.do === "merge" && f.base ? { expectedBase: f.base } : {}),
    ...(x.do === "delete-branch" && f.tipOid ? { expectedTipOid: f.tipOid } : {}),
    ...(x.do === "merge" && method ? { method } : {}),
    ...(x.do === "transfer" && typeof create === "boolean" ? { createLabels: create } : {}),
  };
}

// ---- the change log ----

/** What else Undo did, or what stays on GitHub after it, in the page's words. */
export function noteText(n, t) {
  if (n.code === "edit-history") return t("GitHub keeps the edit history: the words sent stay readable there.");
  if (n.code === "issue-stays") return t("An issue cannot be taken away once it is made: it is closed as not planned, and stays on GitHub.");
  if (n.code === "workflow-status") return t("{field} {from} → {to}, as it was (the Project had moved it).", { field: n.field, from: n.from ?? t("none"), to: n.to ?? t("none") });
  if (n.code === "workflow-state") return n.to === "open" ? t("Reopened, as it was (the Project had closed it).") : t("Closed, as it was (the Project had reopened it).");
  if (n.code === "workflow-not-back") return t("What the Project's workflow did was not put back: {words}", { words: n.words ?? "" });
  return "";
}

/** Why Undo did not put it back, in the page's words. */
export function undoText(r, t) {
  if (!r?.refused) return "";
  return (
    {
      changed: () => t("Not put back: it changed on GitHub since. Left as it is."),
      "not-in-project": () => t("Not put back: it is no longer in the Project."),
      undone: () => t("It was put back already."),
      undoing: () => t("It is being put back already."),
      "undo-of-undo": () => t("An undo is not undone: send the change again instead."),
      own: () => t("It cannot be taken back: GitHub has no way to undo it."),
      "no-undo": () => t("It has no way back on GitHub."),
      "draft-made-issue": () => t("A draft that became an issue has no way back on GitHub: close the issue (or delete it there) if it should not be."),
      gone: () => t("Not put back: it is not on GitHub any more."),
      edited: () => t("Not put back: it was edited since. Left as it is."),
      closed: () => t("Not put back: it is closed already. Left as it is."),
      "draft-touched": () => t("Not put back: someone changed the draft since, and deleting it would lose that."),
      account: () => t("Not put back: it was made as {was}, and the project goes as {now} now. Open the project as {was} again to put it back, or put it back on GitHub.", { was: r.was ?? "?", now: r.now ?? "?" }),
    }[r.code]?.() ?? r.refused
  );
}

/** A change that has no Undo, in the page's words. */
export const noUndoWord = (c, t) => (c.noUndoCode === "own" ? t("cannot be undone") : t("no undo"));
