// What cannot be taken back: a pull request merged, its branch deleted, an
// issue moved to another repo or deleted, a review given. An agent's apply
// keeps each as a proposal (it never sends one), and only the person's own
// button on the page sends it, on this computer: never Apply, never a
// command. Opening the button reads its facts fresh from GitHub (`facts`);
// its second click sends it once they are read again and are still so
// (`check`: what the person was shown comes back with the click and must
// still be so: a merge's head commit and base branch, a review's head
// commit, a branch's tip commit; GitHub is told a merge's head commit as
// expectedHeadOid and a review's as commitOID). An answer that does not say whether it was made
// makes it unsure: it is looked for on GitHub (`look`) before the button
// sends it again, and nothing sends it again by itself.
//
// Each kind: `prepare` (when it is proposed: what it is on, in the form it is
// sent), `facts` (as GitHub has them now, for the person to read before the
// second click: {can, why, warn, …}, the reasons as codes the page words),
// `check` (the facts again, right before it is sent: still what was shown),
// `send` (one request), `look` (after an unclear answer: what was made, or
// null), `what` (the change log's words) and `patch` (the snapshot after).

import { change as ghChange, GhError, graphql } from "./gh.mjs";
import { meNow } from "./host.mjs";
import { Fail, findItem, keyOf, now, sameLogin, shortRef } from "./store.mjs";

export const OWN_KINDS = ["merge", "delete-branch", "transfer", "delete-issue", "review"];
/** Why one waits, for the agent (the page has its own words for the code "own"). */
export const OWN_WHY = "it cannot be taken back: only the person sends it, with its own button on the page (never Apply, never a command)";
export const NO_UNDO = "It cannot be taken back: GitHub has no way to undo it.";
const METHODS = ["merge", "squash", "rebase"];
const EVENTS = ["comment", "approve", "request-changes"];
const WRITE = ["WRITE", "MAINTAIN", "ADMIN"];
const lower = (v) => (typeof v === "string" ? v.toLowerCase() : null);
const norm = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/\s+$/, "");
const SKEW_MS = 30 * 1000;

/** A pull request as GitHub has it now, with what merging it and deleting its branch need. */
export const PR_NOW = `query PrNow($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { id nameWithOwner isArchived viewerPermission mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed deleteBranchOnMerge viewerDefaultMergeMethod
  pullRequest(number: $number) { id number title state isDraft mergeable reviewDecision viewerDidAuthor isCrossRepository baseRefName headRefName headRefOid headRef { id target { oid } } viewerCanDeleteHeadRef
    commits(last: 1) { nodes { commit { oid statusCheckRollup { state } } } } } } }`;
/** An issue as GitHub has it now, with what moving and deleting it touch. */
export const ISSUE_NOW = `query IssueNow($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { id nameWithOwner isArchived viewerPermission
  issue(number: $number) { id number title state viewerCanDelete comments { totalCount } subIssues { totalCount } labels(first: 50) { nodes { name } } repository { nameWithOwner } } } }`;
/** Where an issue is now, by its id (it keeps it when it moves): null once it is deleted. */
export const ISSUE_WHERE = `query IssueWhere($id: ID!) { node(id: $id) { ... on Issue { id number url repository { nameWithOwner } } } }`;
/** The repo an issue would move to. */
export const REPO_TO = `query RepoTo($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id nameWithOwner isArchived viewerPermission owner { login } labels(first: 100) { nodes { name } } } }`;
/** The open pull requests a branch is the head or the base of: deleting it touches them. */
export const BRANCH_PRS = `query BranchPrs($owner: String!, $name: String!, $branch: String!) { repository(owner: $owner, name: $name) {
  asHead: pullRequests(states: OPEN, headRefName: $branch, first: 20) { nodes { number isCrossRepository } } asBase: pullRequests(states: OPEN, baseRefName: $branch, first: 20) { nodes { number } } } }`;
/** A pull request's last reviews, to look for one an unclear answer may have made. */
export const REVIEWS_NOW = `query ReviewsNow($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { id reviews(last: 50) { nodes { id url body state submittedAt author { login } } } } } }`;

const split = (key) => {
  const [repo, n] = String(key).split("#");
  const [owner, name] = repo.split("/");
  return { repo, owner, name, number: Number(n) };
};
/** A query's answer, or null when GitHub says it is not there. */
async function read(query, vars) {
  try {
    return await graphql(query, vars);
  } catch (e) {
    if (e instanceof GhError && e.kind === "notfound") return null;
    throw e;
  }
}
async function prNow(key) {
  const { owner, name, number } = split(key);
  const d = await read(PR_NOW, { owner, name, number });
  return d?.repository?.pullRequest ? { r: d.repository, pr: d.repository.pullRequest } : null;
}
async function issueNow(key) {
  const { owner, name, number } = split(key);
  const d = await read(ISSUE_NOW, { owner, name, number });
  return d?.repository?.issue ? { r: d.repository, issue: d.repository.issue } : null;
}

// ---- when it is proposed ----

function itemOf(c, op, kind, what) {
  const word = typeof op?.item === "string" || typeof op?.item === "number" ? String(op.item) : "";
  const item = findItem(c.snap, word);
  if (!item) throw new Fail("Invalid", `${word || "no item"} is not an item of this project (sync, or open its repo)`);
  if (item.kind !== kind) throw new Fail("Invalid", `${what} is for ${kind === "pr" ? "a pull request" : "an issue"}, and ${shortRef(item)} is ${item.kind === "draft" ? "a draft" : item.kind === "pr" ? "a pull request" : "an issue"}`);
  if (c.snap.repos?.[item.repo]?.archived) throw new Fail("Invalid", `${item.repo} is archived: GitHub lets nothing be written there`);
  return item;
}
const ref = (c, key) => {
  const item = c.snap.items?.[key];
  const many = Object.keys(c.snap.repos ?? {}).length > 1;
  if (item) return shortRef(item, many);
  const { repo, number } = split(key);
  return many ? `${repo.split("/")[1]}#${number}` : `#${number}`;
};
const methodOf = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const m = lower(String(v));
  if (!METHODS.includes(m)) throw new Fail("Invalid", `merge: method is merge, squash or rebase`);
  return m;
};
const eventOf = (v) => {
  const e = lower(String(v ?? "comment")).replace(/[\s_]+/g, "-");
  if (!EVENTS.includes(e)) throw new Fail("Invalid", 'review: event is "comment", "approve" or "request-changes"');
  return e;
};
const allowed = (r) => METHODS.filter((m) => r[m === "merge" ? "mergeCommitAllowed" : `${m}MergeAllowed`] === true);

// ---- the facts, as GitHub has them now ----

async function mergeFacts(c, x) {
  const got = await prNow(x.item);
  const base = { kind: "merge", item: x.item };
  if (!got) return { ...base, can: false, why: "gone", warn: [] };
  const { r, pr } = got;
  const methods = allowed(r);
  const def = lower(r.viewerDefaultMergeMethod);
  const method = x.method ?? (methods.includes(def) ? def : methods[0] ?? null);
  const state = pr.state === "MERGED" ? "merged" : lower(pr.state);
  const checks = lower(pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state);
  const why =
    state === "merged" ? "merged" : state !== "open" ? "closed" : r.isArchived ? "archived" : pr.isDraft ? "draft" : !WRITE.includes(r.viewerPermission) ? "permission" : pr.mergeable === "CONFLICTING" ? "conflicts" : pr.mergeable !== "MERGEABLE" ? "unknown" : !method || !methods.includes(method) ? "method" : null;
  const warn = [checks === "failure" || checks === "error" ? "checks-failing" : null, checks === "pending" || checks === "expected" ? "checks-pending" : null, pr.reviewDecision === "CHANGES_REQUESTED" ? "changes-requested" : pr.reviewDecision === "REVIEW_REQUIRED" ? "review-required" : null].filter(Boolean);
  return { ...base, id: pr.id, title: pr.title, base: pr.baseRefName, head: pr.headRefName, headOid: pr.headRefOid, method, methods, checks, review: pr.reviewDecision ?? null, mergeable: pr.mergeable, draft: pr.isDraft === true, state, deleteBranch: r.deleteBranchOnMerge === true, can: !why, why, warn };
}

async function branchFacts(c, x) {
  const got = await prNow(x.item);
  const base = { kind: "delete-branch", item: x.item };
  if (!got) return { ...base, can: false, why: "gone", warn: [] };
  const { r, pr } = got;
  const state = pr.state === "MERGED" ? "merged" : lower(pr.state);
  const exists = Boolean(pr.headRef?.id);
  const tipOid = pr.headRef?.target?.oid ?? null;
  // The open pull requests it is the head of or the base of.
  let headOf = [];
  let baseOf = [];
  if (exists && !pr.isCrossRepository) {
    const { owner, name } = split(x.item);
    const d = await read(BRANCH_PRS, { owner, name, branch: pr.headRefName });
    headOf = (d?.repository?.asHead?.nodes ?? []).filter((p) => p.isCrossRepository !== true && p.number !== pr.number).map((p) => p.number);
    baseOf = (d?.repository?.asBase?.nodes ?? []).map((p) => p.number);
  }
  const warn = [headOf.length ? "head-of-open" : null, baseOf.length ? "base-of-open" : null].filter(Boolean);
  // GitHub says no when commits came on the branch after the pull request was closed, while an open pull request
  // is from it or into it (seen on GitHub: either is enough), and when the branch is protected or gh's login may not.
  const no = tipOid && tipOid !== pr.headRefOid ? "tip-ahead" : warn.length ? "in-use" : "protected";
  const why = state === "open" ? "open" : pr.isCrossRepository ? "cross-repo" : !exists ? "branch-gone" : r.isArchived ? "archived" : pr.viewerCanDeleteHeadRef !== true ? no : null;
  return { ...base, title: pr.title, branch: pr.headRefName, refId: pr.headRef?.id ?? null, tipOid, prHeadOid: pr.headRefOid, headOf, baseOf, state, exists, can: !why, why, warn };
}

async function transferFacts(c, x) {
  const got = await issueNow(x.item);
  // The labels the repo it goes to lacks are lost there, unless they are made there: as proposed, or as the person chose on its button.
  const create = typeof x.own?.createLabels === "boolean" ? x.own.createLabels : x.createLabels === true;
  const base = { kind: "transfer", item: x.item, from: split(x.item).repo, to: x.to, createLabels: create };
  if (!got) return { ...base, can: false, why: "gone", warn: [] };
  const { r, issue } = got;
  const { owner, name } = split(`${x.to}#0`);
  const d = await read(REPO_TO, { owner, name });
  const to = d?.repository ?? null;
  const labels = (issue.labels?.nodes ?? []).map((l) => l.name);
  const there = new Set((to?.labels?.nodes ?? []).map((l) => l.name.toLowerCase()));
  const missing = labels.filter((l) => !there.has(l.toLowerCase()));
  const why = !to ? "no-repo" : to.nameWithOwner === r.nameWithOwner ? "same-repo" : to.owner?.login?.toLowerCase() !== r.nameWithOwner.split("/")[0].toLowerCase() ? "other-owner" : r.isArchived ? "archived" : to.isArchived ? "archived-to" : !WRITE.includes(r.viewerPermission) || !WRITE.includes(to.viewerPermission) ? "permission" : null;
  return { ...base, id: issue.id, repoId: to?.id ?? null, title: issue.title, state: lower(issue.state), labels, lost: create ? [] : missing, made: create ? missing : [], can: !why, why, warn: [] };
}

async function deleteFacts(c, x) {
  const got = await issueNow(x.item);
  const base = { kind: "delete-issue", item: x.item };
  if (!got) return { ...base, can: false, why: "gone", warn: [] };
  const { issue } = got;
  const why = issue.viewerCanDelete !== true ? "permission" : null;
  return { ...base, id: issue.id, title: issue.title, state: lower(issue.state), comments: issue.comments?.totalCount ?? 0, subIssues: issue.subIssues?.totalCount ?? 0, can: !why, why, warn: [] };
}

async function reviewFacts(c, x) {
  const got = await prNow(x.item);
  const base = { kind: "review", item: x.item, event: x.event, body: x.body };
  if (!got) return { ...base, can: false, why: "gone", warn: [] };
  const { r, pr } = got;
  const state = pr.state === "MERGED" ? "merged" : lower(pr.state);
  const own = pr.viewerDidAuthor === true;
  const why = state !== "open" ? state : r.isArchived ? "archived" : own && x.event !== "comment" ? "own" : null;
  return { ...base, id: pr.id, title: pr.title, headOid: pr.headRefOid, state, own, can: !why, why, warn: [] };
}

/** Turned down by a check right before sending: the reason's code for the page, English for the rest. */
const WHY = {
  gone: "it is not on GitHub any more",
  merged: "it is merged already",
  closed: "it is closed",
  archived: "its repo is archived",
  "archived-to": "the repo it would go to is archived",
  draft: "it is a draft: mark it ready for review first",
  permission: "gh's login may not do this there",
  protected: "GitHub does not let this branch be deleted from here (it is protected, or gh's login may not)",
  "tip-ahead": "commits came on the branch after the pull request was closed, and GitHub does not let it be deleted from here",
  "in-use": "open pull requests are still from the branch or into it, and GitHub does not let it be deleted from here until they are merged or closed",
  conflicts: "it has conflicts with its base branch",
  unknown: "GitHub is still working out whether it merges: open it again in a moment",
  method: "that way of merging is not allowed in the repo",
  open: "the pull request is open: its branch is deleted after it is merged or closed",
  "cross-repo": "its branch is in another repo (a fork)",
  "branch-gone": "its branch is gone already",
  "no-repo": "there is no such repo, or gh's login may not see it",
  "same-repo": "it is in that repo already",
  "other-owner": "GitHub moves an issue only to a repo of the same owner",
  own: "one's own pull request takes only a comment review",
  "head-moved": "new commits came since you read it: open it again and read what it is on now",
  "base-moved": "its base branch was changed since you read it: open it again and read where it merges now",
  "tip-moved": "new commits came on the branch since you read it: open it again and read what is deleted now",
};
const held = (why) => new Fail("Invalid", `not sent: ${WHY[why] ?? why}`, { hold: why });

// ---- the kinds ----

export const OWN = {
  merge: {
    async prepare(c, entry, op) {
      const item = itemOf(c, op, "pr", "merge");
      if (item.state !== "open") throw new Fail("Invalid", `${shortRef(item)} is ${item.state}: only an open pull request merges`);
      const method = methodOf(op.method);
      if (method) {
        const f = await mergeFacts(c, { item: item.key, method });
        if (!f.methods?.includes(method)) throw new Fail("Invalid", `merge: ${item.repo} does not allow ${method} (it allows ${(f.methods ?? []).join(", ") || "none"})`);
      }
      return { content: { item: item.key, method }, target: { key: item.key, title: item.title }, what: `merge ${ref(c, item.key)}${method ? ` (${method})` : ""}`, texts: [], repo: item.repo };
    },
    facts: mergeFacts,
    async check(c, p, x) {
      // The way the person chose on the page, if any; else the proposed one, or the repo's own.
      const f = await mergeFacts(c, { ...x, method: x.own?.method ?? x.method });
      if (!f.can) throw held(f.why);
      // Into the base branch the person read, at the head commit they read: else it is not sent.
      if (!x.own?.expectedBase || x.own.expectedBase !== f.base) throw held("base-moved");
      if (!x.own?.expectedHeadOid || x.own.expectedHeadOid !== f.headOid) throw held("head-moved");
      Object.assign(x, { prId: f.id, chosen: f.method, base: f.base, headOid: f.headOid });
    },
    async send(c, p, x) {
      const d = await ghChange("mutation MergePullRequest($input: MergePullRequestInput!) { mergePullRequest(input: $input) { pullRequest { id state mergedAt mergeCommit { oid } } } }", { input: { pullRequestId: x.prId, expectedHeadOid: x.headOid, mergeMethod: x.chosen.toUpperCase() } });
      const pr = d.mergePullRequest?.pullRequest;
      return { key: x.item, method: x.chosen, base: x.base, headOid: x.headOid, commit: pr?.mergeCommit?.oid ?? null };
    },
    async look(c, p, x) {
      const got = await prNow(x.item);
      return got?.pr.state === "MERGED" ? { key: x.item, method: x.own?.method ?? x.method ?? null, base: got.pr.baseRefName, headOid: got.pr.headRefOid } : null;
    },
    what: (c, p, m) => `merged ${ref(c, m.key)} into ${m.base}${m.method ? ` (${m.method})` : ""}`,
    patch: (snap, m) => snap.items[m.key] && Object.assign(snap.items[m.key], { state: "merged", closedAt: now(), mergedAt: now() }),
  },
  "delete-branch": {
    async prepare(c, entry, op) {
      const item = itemOf(c, op, "pr", "delete-branch");
      if (item.state === "open") throw new Fail("Invalid", `${shortRef(item)} is open: its branch is deleted after it is merged or closed`);
      return { content: { item: item.key }, target: { key: item.key, title: item.title }, what: `delete the branch of ${ref(c, item.key)}`, texts: [], repo: item.repo };
    },
    facts: branchFacts,
    async check(c, p, x) {
      const f = await branchFacts(c, x);
      if (!f.can) throw held(f.why);
      // The branch at the commit the person read: new commits on it since, it is not deleted.
      if (!x.own?.expectedTipOid || x.own.expectedTipOid !== f.tipOid) throw held("tip-moved");
      Object.assign(x, { refId: f.refId, branch: f.branch, tipOid: f.tipOid });
    },
    async send(c, p, x) {
      try {
        await ghChange("mutation DeleteRef($input: DeleteRefInput!) { deleteRef(input: $input) { clientMutationId } }", { input: { refId: x.refId } });
      } catch (e) {
        // Deleted already (by an earlier try): what was wanted.
        if (!(e instanceof GhError && e.kind === "notfound") || (await branchFacts(c, x)).exists) throw e;
      }
      return { key: x.item, branch: x.branch, tipOid: x.tipOid };
    },
    async look(c, p, x) {
      const f = await branchFacts(c, x);
      return f.why === "branch-gone" ? { key: x.item, branch: f.branch } : null;
    },
    what: (c, p, m) => `deleted the branch ${m.branch} of ${ref(c, m.key)}`,
    patch: () => {},
  },
  transfer: {
    async prepare(c, entry, op) {
      const item = itemOf(c, op, "issue", "transfer");
      const word = String(op.to ?? op.repo ?? "").trim();
      if (!word) throw new Fail("Invalid", 'transfer: give to (the repo: "owner/name", or "name" of the same owner)');
      const to = word.includes("/") ? word : `${item.repo.split("/")[0]}/${word}`;
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(to)) throw new Fail("Invalid", `transfer: ${word} is not a repo's name`);
      if (to.toLowerCase() === item.repo.toLowerCase()) throw new Fail("Invalid", `transfer: ${shortRef(item)} is in ${item.repo} already`);
      if (to.split("/")[0].toLowerCase() !== item.repo.split("/")[0].toLowerCase()) throw new Fail("Invalid", "transfer: GitHub moves an issue only to a repo of the same owner");
      const d = await read(REPO_TO, { owner: to.split("/")[0], name: to.split("/")[1] });
      if (!d?.repository) throw new Fail("Invalid", `transfer: there is no repo ${to}, or gh's login may not see it`);
      if (d.repository.isArchived) throw new Fail("Invalid", `transfer: ${to} is archived`);
      const content = { item: item.key, id: item.id ?? null, to: d.repository.nameWithOwner, createLabels: op.createLabels === true };
      return { content, target: { key: item.key, title: item.title }, what: `move ${ref(c, item.key)} to ${content.to}`, texts: [], repo: item.repo };
    },
    facts: transferFacts,
    async check(c, p, x) {
      const f = await transferFacts(c, x);
      if (!f.can) throw held(f.why);
      Object.assign(x, { issueId: f.id, repoId: f.repoId, create: f.createLabels });
    },
    async send(c, p, x) {
      const d = await ghChange("mutation TransferIssue($input: TransferIssueInput!) { transferIssue(input: $input) { issue { id number url repository { nameWithOwner } } } }", { input: { issueId: x.issueId, repositoryId: x.repoId, createLabelsIfMissing: x.create === true } });
      const n = d.transferIssue?.issue;
      return { key: x.item, id: x.issueId, to: x.to, ...(n?.repository ? { now: keyOf(n.repository.nameWithOwner, n.number), url: n.url } : {}) };
    },
    async look(c, p, x) {
      const id = x.id ?? c.snap.items[x.item]?.id;
      if (!id) return null;
      const d = await read(ISSUE_WHERE, { id });
      const n = d?.node;
      return n?.repository?.nameWithOwner?.toLowerCase() === x.to.toLowerCase() ? { key: x.item, id, to: x.to, now: keyOf(n.repository.nameWithOwner, n.number), url: n.url } : null;
    },
    what: (c, p, m) => `moved ${ref(c, m.key)} to ${m.to}${m.now ? ` (now #${m.now.split("#")[1]})` : ""}`,
    patch: (snap, m) => delete snap.items[m.key],
  },
  "delete-issue": {
    async prepare(c, entry, op) {
      const item = itemOf(c, op, "issue", "delete-issue");
      return { content: { item: item.key, id: item.id ?? null }, target: { key: item.key, title: item.title }, what: `delete ${ref(c, item.key)}`, texts: [], repo: item.repo };
    },
    facts: deleteFacts,
    async check(c, p, x) {
      const f = await deleteFacts(c, x);
      if (!f.can) throw held(f.why);
      Object.assign(x, { issueId: f.id, title: f.title });
    },
    async send(c, p, x) {
      await ghChange("mutation DeleteIssue($input: DeleteIssueInput!) { deleteIssue(input: $input) { clientMutationId } }", { input: { issueId: x.issueId } });
      return { key: x.item, id: x.issueId, title: x.title };
    },
    async look(c, p, x) {
      const id = x.id ?? c.snap.items[x.item]?.id;
      if (!id) return null;
      const d = await read(ISSUE_WHERE, { id });
      return d?.node ? null : { key: x.item, id, title: c.snap.items[x.item]?.title ?? null };
    },
    what: (c, p, m) => `deleted ${ref(c, m.key)}${m.title ? `: "${m.title}"` : ""}`,
    patch: (snap, m) => delete snap.items[m.key],
  },
  review: {
    async prepare(c, entry, op) {
      const item = itemOf(c, op, "pr", "review");
      const event = eventOf(op.event);
      const body = typeof op.body === "string" ? op.body.replace(/\s+$/, "") : op.body === undefined || op.body === null ? "" : null;
      if (body === null) throw new Fail("Invalid", "review: body is text");
      if (event !== "approve" && !body.trim()) throw new Fail("Invalid", `review: a ${event} review needs a body`);
      if (body.length > 65536) throw new Fail("Invalid", "review: a body is at most 65536 characters");
      if (event !== "comment" && meNow(c.snap) && sameLogin(item.author, meNow(c.snap))) throw new Fail("Invalid", `review: ${shortRef(item)} is the person's own pull request, which takes only a comment review`);
      return { content: { item: item.key, event, body }, target: { key: item.key, title: item.title }, what: `review ${ref(c, item.key)}: ${event}`, texts: [body], repo: item.repo };
    },
    facts: reviewFacts,
    async check(c, p, x) {
      const f = await reviewFacts(c, x);
      if (!f.can) throw held(f.why);
      // On the head commit the person read: new commits since, it is not sent (and GitHub is told the commit).
      if (!x.own?.expectedHeadOid || x.own.expectedHeadOid !== f.headOid) throw held("head-moved");
      Object.assign(x, { prId: f.id, headOid: f.headOid });
    },
    async send(c, p, x) {
      const d = await ghChange("mutation AddReview($input: AddPullRequestReviewInput!) { addPullRequestReview(input: $input) { pullRequestReview { id url state submittedAt } } }", { input: { pullRequestId: x.prId, commitOID: x.headOid, event: x.event.toUpperCase().replace("-", "_"), body: x.body } });
      const r = d.addPullRequestReview?.pullRequestReview;
      return { key: x.item, reviewId: r?.id ?? null, url: r?.url ?? null, event: x.event, body: x.body, headOid: x.headOid };
    },
    async look(c, p, x, { from, claimed, login }) {
      const { owner, name, number } = split(x.item);
      const d = await read(REVIEWS_NOW, { owner, name, number });
      const since = Date.parse(from ?? 0) - SKEW_MS;
      const hit = (d?.repository?.pullRequest?.reviews?.nodes ?? []).filter((r) => r.author?.login === login && norm(r.body) === norm(x.body) && Date.parse(r.submittedAt ?? 0) >= since && !claimed.has(r.id)).at(-1);
      return hit ? { key: x.item, reviewId: hit.id, url: hit.url, event: x.event, body: x.body } : null;
    },
    what: (c, p, m) => `review on ${ref(c, m.key)}: ${m.event}`,
    patch: () => {},
  },
};
