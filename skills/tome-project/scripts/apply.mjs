// `apply`: the only way an agent changes GitHub. Two kinds of change:
//
// - Sent at once: the changes that can be put back (labels, assignees,
//   milestone, type, parent, blocked by, close / reopen, a Project's fields,
//   adding to a Project, archiving), on items the person pointed at: those a
//   comment of theirs points at (`for` the comment) or names in its words, or
//   at most CHAT_MAX items said in the chat (`for: "chat"`).
// - Proposed (proposals.mjs): what is said in the person's name (a comment,
//   a new issue, an edited title or body, a Project's draft) and those same
//   changes on items nobody pointed at, or more than CHAT_MAX from the chat,
//   or that wait for something proposed. Nothing is sent: the page shows
//   them dashed, and the person sends the ones they check from there.
// - What cannot be taken back (merging a pull request, deleting its branch,
//   moving or deleting an issue, a review: own.mjs): proposed too, and never
//   sent with the rest. Only its own button on the page sends it, on this
//   computer, after the person read its facts fresh from GitHub.
//
// The line is held here, in the script, not left to the agent.
//
// Before each change it reads the item again from GitHub and keeps the old
// value beside the new in the change log (`changes.json`); `undo` puts one
// back, unless the item is no longer what was sent.

import path from "node:path";
import { current, change as ghChange, graphql, GhError, oneBatch } from "./gh.mjs";
import { meNow, need, withAccount } from "./host.mjs";
import { OWN_KINDS, OWN_WHY, propose, PERSON, PERSON_MAX, Proposals, refsIn, undoSaid } from "./proposals.mjs";
import { alive, atomicWrite, dataDir, Fail, findItem, keyOf, namedIn, now, readJson, sameLogin, saveSnapshot, shortRef, withLock } from "./store.mjs";
import { VALUE_TYPES } from "./sync.mjs";

export const CHAT_MAX = 5;
export const MAX_OPS = 50;
export const DIRECT = ["label", "assignee", "milestone", "type", "parent", "blocked-by", "close", "reopen", "field", "add-to-project", "archive", "unarchive"];
export { OWN_KINDS, PERSON, PERSON_MAX };

const LATER_WHY = "not sent: it is not a change made from here. Tell the person what you would send; they send it themselves on GitHub.";
const NOT_YET = {
  lock: "Locking a conversation is not a change of this kind",
};
/** Words for a change that has another name here. */
const OTHER_NAME = {
  "sub-issue": '"new-issue" with "parent"',
  title: '"edit" with "title"',
  body: '"edit" with "body"',
  "convert-draft": '"draft-to-issue"',
  delete: '"delete-issue"',
};

// ---- reading an item as it is now ----

const FIELD = `field { ... on ProjectV2FieldCommon { id name dataType } }`;
const VALUES = `fieldValues(first: 30) { nodes { __typename
  ... on ProjectV2ItemFieldSingleSelectValue { name optionId ${FIELD} }
  ... on ProjectV2ItemFieldIterationValue { title iterationId ${FIELD} }
  ... on ProjectV2ItemFieldTextValue { text ${FIELD} }
  ... on ProjectV2ItemFieldNumberValue { number ${FIELD} }
  ... on ProjectV2ItemFieldDateValue { date ${FIELD} } } }`;
const PROJECT_ITEMS = `projectItems(first: 20, includeArchived: true) { nodes { id isArchived project { id } ${VALUES} } }`;
/**
 * An item as it is now. Its Project items only when a GitHub Project is
 * open: GitHub turns down the whole query, for a login without the project
 * scope (gh's default), when it names a Project's object.
 */
export function itemNowQuery(withProject) {
  const common = `id number title state labels(first: 100) { nodes { id name } } assignees(first: 30) { nodes { id login } } milestone { id title }${withProject ? ` ${PROJECT_ITEMS}` : ""}`;
  return `query ItemNow($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    isArchived
    item: issueOrPullRequest(number: $number) { __typename
      ... on Issue { ${common} stateReason(enableDuplicate: true) issueType { id name } parent { id number repository { nameWithOwner } } blockedBy(first: 50) { nodes { id number repository { nameWithOwner } } } }
      ... on PullRequest { ${common} }
    }
  }
}`;
}
const ITEM_NOW = { plain: itemNowQuery(false), project: itemNowQuery(true) };
export const DRAFT_NOW = `query DraftNow($id: ID!) { node(id: $id) { ... on ProjectV2Item { id isArchived project { id } ${VALUES} content { ... on DraftIssue { id title } } } } }`;
export const REPO_IDS = `query RepoIds($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id isArchived labels(first: 100) { nodes { id name } } milestones(first: 100, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { id title number state } } issueTypes(first: 30) { nodes { id name isEnabled } } } }`;
export const USER_ID = `query UserId($login: String!) { user(login: $login) { id login } }`;

const MUTATIONS = {
  addLabelsToLabelable: "AddLabelsToLabelableInput",
  removeLabelsFromLabelable: "RemoveLabelsFromLabelableInput",
  addAssigneesToAssignable: "AddAssigneesToAssignableInput",
  removeAssigneesFromAssignable: "RemoveAssigneesFromAssignableInput",
  updateIssue: "UpdateIssueInput",
  updatePullRequest: "UpdatePullRequestInput",
  updateIssueIssueType: "UpdateIssueIssueTypeInput",
  addSubIssue: "AddSubIssueInput",
  removeSubIssue: "RemoveSubIssueInput",
  addBlockedBy: "AddBlockedByInput",
  removeBlockedBy: "RemoveBlockedByInput",
  closeIssue: "CloseIssueInput",
  reopenIssue: "ReopenIssueInput",
  closePullRequest: "ClosePullRequestInput",
  reopenPullRequest: "ReopenPullRequestInput",
  updateProjectV2ItemFieldValue: "UpdateProjectV2ItemFieldValueInput",
  clearProjectV2ItemFieldValue: "ClearProjectV2ItemFieldValueInput",
  addProjectV2ItemById: "AddProjectV2ItemByIdInput",
  deleteProjectV2Item: "DeleteProjectV2ItemInput",
  archiveProjectV2Item: "ArchiveProjectV2ItemInput",
  unarchiveProjectV2Item: "UnarchiveProjectV2ItemInput",
};
/** One change on GitHub: `mutation <Name>($input: <Type>!) { <field>(input: $input) { … } }`. */
export async function mutate(field, input) {
  const type = MUTATIONS[field];
  if (!type) throw new Error(`no mutation ${field}`);
  const out = field === "addProjectV2ItemById" ? "item { id }" : "clientMutationId";
  return ghChange(`mutation ${field[0].toUpperCase()}${field.slice(1)}($input: ${type}!) { ${field}(input: $input) { ${out} } }`, { input }).then((d) => d[field]);
}

const lower = (v) => (typeof v === "string" ? v.toLowerCase() : null);
const refKey = (n) => (n?.repository?.nameWithOwner ? keyOf(n.repository.nameWithOwner, n.number) : null);

function valuesOf(node) {
  const out = {};
  for (const v of node?.fieldValues?.nodes ?? []) {
    const name = v?.field?.name;
    if (!name || (v.field.dataType && !VALUE_TYPES.includes(v.field.dataType))) continue;
    const value = "optionId" in v ? v.name : "iterationId" in v ? v.title : "text" in v ? v.text : "number" in v ? v.number : "date" in v ? v.date : null;
    out[name] = { value, fieldId: v.field.id };
  }
  return out;
}

/** An item as GitHub has it now, in the form the changes read: ids by name, the Project's item. */
export async function readNow(c, item) {
  if (item.kind === "draft") {
    const d = await graphql(DRAFT_NOW, { id: item.key.slice("draft:".length) });
    if (!d.node) throw new GhError("notfound", `${item.title}: the draft is no longer in the Project`);
    return { kind: "draft", id: d.node.content?.id ?? null, state: "open", projectItem: { id: d.node.id, archived: d.node.isArchived === true, values: valuesOf(d.node) } };
  }
  const [owner, name] = item.repo.split("/");
  const d = await graphql(c.snap.project ? ITEM_NOW.project : ITEM_NOW.plain, { owner, name, number: item.number });
  const n = d.repository?.item;
  if (!n) throw new GhError("notfound", `${item.key} is not on GitHub (any more), or gh's login may not see it`);
  const pi = c.snap.project ? (n.projectItems?.nodes ?? []).find((p) => p.project?.id === c.snap.project.id) : null;
  return {
    kind: n.__typename === "PullRequest" ? "pr" : "issue",
    id: n.id,
    repoArchived: d.repository?.isArchived === true,
    title: n.title,
    state: n.state === "MERGED" ? "merged" : lower(n.state),
    reason: lower(n.stateReason ?? null),
    labels: new Map((n.labels?.nodes ?? []).map((l) => [l.name, l.id])),
    assignees: new Map((n.assignees?.nodes ?? []).map((u) => [u.login, u.id])),
    milestone: n.milestone ? { id: n.milestone.id, title: n.milestone.title } : null,
    type: n.issueType ? { id: n.issueType.id, name: n.issueType.name } : null,
    parent: n.parent ? { key: refKey(n.parent), id: n.parent.id } : null,
    blockedBy: new Map((n.blockedBy?.nodes ?? []).map((b) => [refKey(b), b.id])),
    projectItem: pi ? { id: pi.id, archived: pi.isArchived === true, values: valuesOf(pi) } : null,
  };
}

export async function repoIds(c, repo) {
  if (!c.repoIds.has(repo)) {
    const [owner, name] = repo.split("/");
    const d = await graphql(REPO_IDS, { owner, name });
    const r = d.repository;
    if (!r) throw new GhError("notfound", `no repo ${repo}`);
    c.repoIds.set(repo, { id: r.id, archived: r.isArchived === true, labels: r.labels?.nodes ?? [], milestones: r.milestones?.nodes ?? [], types: (r.issueTypes?.nodes ?? []).filter((t) => t.isEnabled !== false) });
  }
  return c.repoIds.get(repo);
}

export async function userId(c, login) {
  if (!c.users.has(login)) {
    const d = await graphql(USER_ID, { login });
    if (!d.user) throw new Fail("Invalid", `no GitHub user ${login}`, { hold: "missing" });
    c.users.set(login, d.user.id);
  }
  return c.users.get(login);
}

/** The node id of another item of the project (a parent, a blocker, the issue a duplicate points to). */
export async function idOf(c, key) {
  const item = c.snap.items[key];
  if (item?.id) return item.id;
  const [repo, number] = key.split("#");
  const [owner, name] = repo.split("/");
  const d = await graphql(ITEM_NOW.plain, { owner, name, number: Number(number) });
  if (!d.repository?.item) throw new GhError("notfound", `${key} is not on GitHub`);
  return d.repository.item.id;
}

// ---- the changes, kind by kind ----

const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]).map((x) => String(x).trim()).filter(Boolean);
const ci = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const flags = (n, names) => Object.fromEntries(names.map((x) => [x, n.has(x)]));
const plus = (to, names, yes) => {
  for (const x of names) to[x] = yes;
  return to;
};
/** An add / remove change in words, `+ a, − b`: what it changes, or all it names when it changes nothing (already so). */
const signs = (from, to, name = (k) => k) => {
  const changed = Object.keys(to).filter((k) => to[k] !== from[k]);
  return (changed.length ? changed : Object.keys(to)).map((k) => `${to[k] ? "+" : "−"} ${name(k)}`).join(", ");
};
const diff = (from, to) => ({ on: Object.keys(to).filter((k) => to[k] && !from[k]), off: Object.keys(to).filter((k) => !to[k] && from[k]) });
const needItemInProject = (c, n) => {
  if (!c.snap.project) throw new Fail("Invalid", "this project is repos, not a GitHub Project");
  if (!n.projectItem) throw new Fail("Invalid", "the item is not in the Project");
  return n.projectItem;
};
/** The changes made on the issue or pull request itself (the rest are a Project's): none in an archived repo. */
const REPO_SIDE = ["label", "assignee", "milestone", "type", "parent", "blocked-by", "close", "reopen"];
const ISSUE = ["issue"];
const REPO_ITEMS = ["issue", "pr"];
const ANY = ["issue", "pr", "draft"];

/**
 * Each kind of change: `kinds` it applies to, `prepare` (checks the op and
 * puts it in its plain form, with the names GitHub has: throws Fail when it
 * cannot be), `value` (what the item has now, of what the op touches),
 * `target` (what it should have), `send` (makes `to` true on GitHub from
 * `from`), `patch` (the snapshot's item after), `what` (a few words).
 */
export const KINDS = {
  label: {
    kinds: REPO_ITEMS,
    async prepare(c, op, item) {
      const add = list(op.add);
      const remove = list(op.remove);
      if (!add.length && !remove.length) throw new Fail("Invalid", "label: give add or remove");
      const ids = await repoIds(c, item.repo);
      const real = (x) => ids.labels.find((l) => ci(l.name, x))?.name;
      for (const x of add) if (!real(x)) throw new Fail("Invalid", `no label ${x} in ${item.repo} (making a label is not a change made from here)`, { hold: "missing" });
      return { do: "label", add: add.map(real), remove: remove.map((x) => real(x) ?? x) };
    },
    names: (op) => [...op.add, ...op.remove],
    value: (n, op) => flags(n.labels, [...op.add, ...op.remove]),
    target: (op) => plus(plus({}, op.remove, false), op.add, true),
    async send(c, n, from, to, item) {
      const { on, off } = diff(from, to);
      const ids = await repoIds(c, item.repo);
      if (on.length) await mutate("addLabelsToLabelable", { labelableId: n.id, labelIds: on.map((x) => ids.labels.find((l) => l.name === x).id) });
      if (off.length) await mutate("removeLabelsFromLabelable", { labelableId: n.id, labelIds: off.map((x) => n.labels.get(x)) });
    },
    patch: (item, to) => (item.labels = [...(item.labels ?? []).filter((x) => to[x] !== false), ...Object.keys(to).filter((x) => to[x] && !(item.labels ?? []).includes(x))]),
    what: (from, to) => `label ${signs(from, to)}`,
  },
  assignee: {
    kinds: REPO_ITEMS,
    async prepare(c, op) {
      const me = (x) => (x === "@me" ? meNow(c.snap) : x.replace(/^@/, ""));
      const add = list(op.add).map(me);
      const remove = list(op.remove).map(me);
      if (!add.length && !remove.length) throw new Fail("Invalid", "assignee: give add or remove");
      return { do: "assignee", add, remove };
    },
    value: (n, op) => flags(n.assignees, [...op.add, ...op.remove]),
    target: (op) => plus(plus({}, op.remove, false), op.add, true),
    async send(c, n, from, to) {
      const { on, off } = diff(from, to);
      if (on.length) await mutate("addAssigneesToAssignable", { assignableId: n.id, assigneeIds: await Promise.all(on.map((x) => userId(c, x))) });
      if (off.length) await mutate("removeAssigneesFromAssignable", { assignableId: n.id, assigneeIds: off.map((x) => n.assignees.get(x)) });
    },
    patch: (item, to) => (item.assignees = [...(item.assignees ?? []).filter((x) => to[x] !== false), ...Object.keys(to).filter((x) => to[x] && !(item.assignees ?? []).includes(x))]),
    what: (from, to) => `assignee ${signs(from, to)}`,
  },
  milestone: {
    kinds: REPO_ITEMS,
    async prepare(c, op, item) {
      if (!("to" in op)) throw new Fail("Invalid", "milestone: give to (a title, a number, or null)");
      if (op.to === null || op.to === "" || op.to === "none") return { do: "milestone", to: null };
      const ids = await repoIds(c, item.repo);
      const m = ids.milestones.find((x) => ci(x.title, op.to) || String(x.number) === String(op.to));
      if (!m) throw new Fail("Invalid", `no milestone ${op.to} in ${item.repo}`, { hold: "missing" });
      return { do: "milestone", to: m.title };
    },
    value: (n) => n.milestone?.title ?? null,
    target: (op) => op.to,
    async send(c, n, from, to, item) {
      const id = to === null ? null : (await repoIds(c, item.repo)).milestones.find((m) => m.title === to)?.id;
      if (to !== null && !id) throw new Fail("Invalid", `no milestone ${to} in ${item.repo}`);
      if (n.kind === "pr") await mutate("updatePullRequest", { pullRequestId: n.id, milestoneId: id });
      else await mutate("updateIssue", { id: n.id, milestoneId: id });
    },
    patch: (item, to) => (item.milestone = to),
    what: (from, to) => `milestone ${from ?? "none"} → ${to ?? "none"}`,
  },
  type: {
    kinds: ISSUE,
    async prepare(c, op, item) {
      need("issueTypes");
      if (!("to" in op)) throw new Fail("Invalid", "type: give to (a type's name, or null)");
      if (op.to === null || op.to === "" || op.to === "none") return { do: "type", to: null };
      const t = (await repoIds(c, item.repo)).types.find((x) => ci(x.name, op.to));
      if (!t) throw new Fail("Invalid", `no issue type ${op.to} in ${item.repo}`, { hold: "missing" });
      return { do: "type", to: t.name };
    },
    value: (n) => n.type?.name ?? null,
    target: (op) => op.to,
    async send(c, n, from, to, item) {
      const id = to === null ? null : (await repoIds(c, item.repo)).types.find((t) => t.name === to)?.id;
      await mutate("updateIssueIssueType", { issueId: n.id, issueTypeId: id });
    },
    patch: (item, to) => (item.type = to),
    what: (from, to) => `type ${from ?? "none"} → ${to ?? "none"}`,
  },
  parent: {
    kinds: ISSUE,
    async prepare(c, op, item) {
      need("subIssues");
      if (!("to" in op)) throw new Fail("Invalid", "parent: give to (the parent issue, or null)");
      if (op.to === null || op.to === "none") return { do: "parent", to: null };
      const p = findItem(c.snap, op.to);
      if (!p || p.kind !== "issue") throw new Fail("Invalid", `parent: ${op.to} is not an issue of this project`);
      if (p.key === item.key) throw new Fail("Invalid", "parent: an issue is not its own parent");
      return { do: "parent", to: p.key };
    },
    value: (n) => n.parent?.key ?? null,
    target: (op) => op.to,
    async send(c, n, from, to) {
      if (to === null) await mutate("removeSubIssue", { issueId: n.parent?.id ?? (await idOf(c, from)), subIssueId: n.id });
      else await mutate("addSubIssue", { issueId: await idOf(c, to), subIssueId: n.id, replaceParent: true });
    },
    patch: (item, to) => (item.parent = to),
    what: (from, to) => `parent ${from ? "#" + from.split("#")[1] : "none"} → ${to ? "#" + to.split("#")[1] : "none"}`,
  },
  "blocked-by": {
    kinds: ISSUE,
    async prepare(c, op, item) {
      need("blockedBy");
      const keys = (xs) =>
        list(xs).map((x) => {
          const b = findItem(c.snap, x);
          if (!b || b.kind !== "issue") throw new Fail("Invalid", `blocked-by: ${x} is not an issue of this project`);
          if (b.key === item.key) throw new Fail("Invalid", "blocked-by: an issue does not block itself");
          return b.key;
        });
      const add = keys(op.add);
      const remove = keys(op.remove);
      if (!add.length && !remove.length) throw new Fail("Invalid", "blocked-by: give add or remove");
      return { do: "blocked-by", add, remove };
    },
    value: (n, op) => flags(n.blockedBy, [...op.add, ...op.remove]),
    target: (op) => plus(plus({}, op.remove, false), op.add, true),
    async send(c, n, from, to) {
      const { on, off } = diff(from, to);
      for (const k of on) await mutate("addBlockedBy", { issueId: n.id, blockingIssueId: await idOf(c, k) });
      for (const k of off) await mutate("removeBlockedBy", { issueId: n.id, blockingIssueId: n.blockedBy.get(k) });
    },
    patch: (item, to, op, change, from) => {
      const { on, off } = diff(from ?? {}, to);
      item.blockedBy = Math.max(0, (item.blockedBy ?? 0) + on.length - off.length);
    },
    what: (from, to) => `blocked by ${signs(from, to, (k) => `#${k.split("#")[1]}`)}`,
  },
  close: {
    kinds: REPO_ITEMS,
    async prepare(c, op, item) {
      const reason = String(op.reason ?? "completed").toLowerCase().replace(/[\s_]+/g, "-");
      if (item.kind === "pr") return { do: "close", reason: null };
      if (!["completed", "not-planned", "duplicate"].includes(reason)) throw new Fail("Invalid", "close: reason is completed, not-planned or duplicate");
      if (reason !== "duplicate") return { do: "close", reason: reason.replace("-", "_") };
      need("duplicate");
      const d = findItem(c.snap, op.duplicateOf ?? op.of ?? "");
      if (!d || d.kind !== "issue" || d.key === item.key) throw new Fail("Invalid", "close as a duplicate: give duplicateOf, another issue of this project");
      return { do: "close", reason: "duplicate", duplicateOf: d.key };
    },
    value: (n) => (n.state === "open" ? { state: "open" } : { state: n.state, ...(n.kind === "issue" ? { reason: n.reason } : {}) }),
    target: (op) => ({ state: "closed", ...(op.reason ? { reason: op.reason } : {}) }),
    send: (c, n, from, to, item, op) => toState(c, n, to, op),
    patch: (item, to) => Object.assign(item, { state: to.state, reason: to.reason ?? null, closedAt: to.state === "open" ? null : now() }),
    what: (from, to, op) => (to.state === "open" ? "reopen" : `close${to.reason ? ` · ${to.reason.replace("_", " ")}` : ""}${op?.duplicateOf ? ` of #${op.duplicateOf.split("#")[1]}` : ""}`),
  },
  reopen: {
    kinds: REPO_ITEMS,
    prepare: async () => ({ do: "reopen" }),
    value: (n) => (n.state === "open" ? { state: "open" } : { state: n.state, ...(n.kind === "issue" ? { reason: n.reason } : {}) }),
    target: () => ({ state: "open" }),
    send: (c, n, from, to, item, op) => toState(c, n, to, op),
    patch: (item, to) => Object.assign(item, { state: to.state, reason: to.reason ?? null, closedAt: to.state === "open" ? null : now() }),
    what: (from, to) => (to.state === "open" ? "reopen" : `close${to.reason ? ` · ${to.reason.replace("_", " ")}` : ""}`),
  },
  field: {
    kinds: ANY,
    async prepare(c, op) {
      if (!c.snap.project) throw new Fail("Invalid", "field: this project is repos, not a GitHub Project");
      const f = c.snap.project.fields.find((x) => ci(x.name, op.field ?? ""));
      const other = (c.snap.project.others ?? []).find((x) => ci(x, op.field ?? ""));
      if (!f && other) throw new Fail("Invalid", `field: ${other} is not set from here (it is the item's own: labels, assignees and the milestone have their own changes; a title is edited on GitHub)`);
      if (!f) throw new Fail("Invalid", `field: the Project has no field ${op.field}`);
      if (!["single", "iteration", "text", "number", "date"].includes(f.type)) throw new Fail("Invalid", `field: ${f.name} is not set from here (labels, assignees and the milestone have their own changes)`);
      if (!("to" in op)) throw new Fail("Invalid", "field: give to (a value, or null to clear it)");
      if (op.to === null || op.to === "") return { do: "field", field: f.name, to: null };
      if (f.type === "single") {
        const o = f.options.find((x) => ci(x.name, op.to));
        if (!o) throw new Fail("Invalid", `field: ${f.name} has no option ${op.to} (${f.options.map((x) => x.name).join(", ")})`);
        return { do: "field", field: f.name, to: o.name };
      }
      if (f.type === "iteration") {
        const it = f.iterations.find((x) => ci(x.title, op.to));
        if (!it) throw new Fail("Invalid", `field: ${f.name} has no iteration ${op.to}`);
        return { do: "field", field: f.name, to: it.title };
      }
      if (f.type === "number") {
        const v = Number(op.to);
        if (!Number.isFinite(v)) throw new Fail("Invalid", `field: ${f.name} is a number`);
        return { do: "field", field: f.name, to: v };
      }
      if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(op.to))) throw new Fail("Invalid", `field: ${f.name} is a date (YYYY-MM-DD)`);
      return { do: "field", field: f.name, to: String(op.to) };
    },
    value: (n, op) => n.projectItem?.values?.[op.field]?.value ?? null,
    target: (op) => op.to,
    async send(c, n, from, to, item, op) {
      const pi = needItemInProject(c, n);
      const f = c.snap.project.fields.find((x) => x.name === op.field);
      const base = { projectId: c.snap.project.id, itemId: pi.id, fieldId: f.id };
      if (to === null) return void (await mutate("clearProjectV2ItemFieldValue", base));
      const value =
        f.type === "single" ? { singleSelectOptionId: f.options.find((o) => o.name === to).id } : f.type === "iteration" ? { iterationId: f.iterations.find((x) => x.title === to).id } : f.type === "number" ? { number: Number(to) } : f.type === "date" ? { date: to } : { text: String(to) };
      await mutate("updateProjectV2ItemFieldValue", { ...base, value });
    },
    patch: (item, to, op) => {
      item.fields = { ...(item.fields ?? {}) };
      if (to === null) delete item.fields[op.field];
      else item.fields[op.field] = to;
    },
    what: (from, to, op) => `${op.field} ${from ?? "none"} → ${to ?? "none"}`,
  },
  "add-to-project": {
    kinds: REPO_ITEMS,
    async prepare(c) {
      if (!c.snap.project) throw new Fail("Invalid", "add-to-project: this project is repos, not a GitHub Project");
      return { do: "add-to-project" };
    },
    value: (n) => Boolean(n.projectItem),
    target: () => true,
    async send(c, n, from, to, item, op, change) {
      if (to) {
        const r = await mutate("addProjectV2ItemById", { projectId: c.snap.project.id, contentId: n.id });
        if (change) change.projectItem = r?.item?.id ?? null;
      } else await mutate("deleteProjectV2Item", { projectId: c.snap.project.id, itemId: n.projectItem.id });
    },
    patch: (item, to, op, change) => Object.assign(item, to ? { inProject: true, projectItem: change?.projectItem ?? item.projectItem ?? null, archived: false, fields: item.fields ?? {} } : { inProject: false, projectItem: null, fields: {} }),
    what: (from, to) => (to ? "add to the Project" : "take out of the Project"),
  },
  archive: {
    kinds: ANY,
    async prepare(c) {
      if (!c.snap.project) throw new Fail("Invalid", "archive: this project is repos, not a GitHub Project");
      return { do: "archive" };
    },
    value: (n) => n.projectItem?.archived ?? null,
    target: () => true,
    async send(c, n, from, to) {
      const pi = needItemInProject(c, n);
      await mutate(to ? "archiveProjectV2Item" : "unarchiveProjectV2Item", { projectId: c.snap.project.id, itemId: pi.id });
    },
    patch: (item, to) => (item.archived = to),
    what: (from, to) => (to ? "archive in the Project" : "unarchive in the Project"),
  },
};
KINDS.unarchive = { ...KINDS.archive, prepare: async (c) => ({ ...(await KINDS.archive.prepare(c)), do: "unarchive" }), target: () => false };

async function toState(c, n, to, op) {
  if (n.state === "merged") throw new Fail("Invalid", "a merged pull request cannot be closed or reopened");
  if (to.state === "open") return void (await mutate(n.kind === "pr" ? "reopenPullRequest" : "reopenIssue", n.kind === "pr" ? { pullRequestId: n.id } : { issueId: n.id }));
  if (n.kind === "pr") return void (await mutate("closePullRequest", { pullRequestId: n.id }));
  const input = { issueId: n.id, stateReason: (to.reason ?? "completed").toUpperCase() };
  if (to.reason === "duplicate" && op?.duplicateOf) input.duplicateIssueId = await idOf(c, op.duplicateOf);
  await mutate("closeIssue", input);
}

export const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
function sorted(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v ?? null;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
}

// ---- a Project's own workflows ----

// A new GitHub Project has two workflows on: "Item closed" moves a closed
// issue's card to Done (a few seconds later), and "Auto-close issue" closes
// an issue whose Status is set to Done (within a second). Neither runs the
// other way, and either may be off. So a change of one half (the issue's
// being open, or its Status) keeps what the other half should be when no
// workflow acts (`watch`). When the Project is read again a few seconds
// later (the settle read after apply and undo), a different value there is
// what a workflow did, and noteWorkflows keeps it on the change
// (`workflow`: from, to). Undo puts that step back too, only then, and only
// while the value is still the one the Project set. No read again, no
// record: then undo puts back only what was sent.

const HALVES = ["status", "state"];

/** What the other half should be after this change when no workflow acts: the Status after a close or reopen, the issue's state after its Status is set. Null: nothing to watch. */
function watchOf(c, n, kind, op) {
  const status = c.snap.project?.status;
  if (!status || !n.projectItem || n.kind === "draft") return null;
  if (kind === "close" || kind === "reopen") return { half: "status", field: status, value: n.projectItem.values?.[status]?.value ?? null };
  if (kind === "field" && op.field === status) return { half: "state", value: n.state };
  return null;
}

/** Whether a change itself sets this half of its item (then a workflow's step on that half is not looked for before it). */
const sets = (change, half, status) => (half === "status" ? change.do === "field" && change.op?.field === status : ["close", "reopen"].includes(change.do));
const sentValue = (change, half) => (half === "status" ? change.to : change.to?.state);

/**
 * After the Project was read again a few seconds after these changes (one
 * apply's batch, or one undo, in order): what its workflows did after each,
 * kept on the change in the log. A change's other half is compared with
 * what it should be: what it was, or what a later change of the batch on
 * the same item sent to it. When two changes of the batch watch the same
 * half of one item, only the last one can be given the step. Answers
 * [{change, item, did}].
 */
export function noteWorkflows(entry, snap, ids) {
  const status = snap.project?.status;
  if (!status || !ids?.length) return [];
  const noted = [];
  new Changes(entry.id).change((v) => {
  const batch = ids.map((id) => v.list.find((x) => x.id === id)).filter(Boolean);
  batch.forEach((change, i) => {
    const w = change.watch;
    if (!w || !HALVES.includes(w.half) || change.workflow || change.undone) return;
    const item = snap.items[change.item];
    if (!item || item.inProject !== true) return;
    const later = batch.slice(i + 1).filter((x) => x.item === change.item);
    if (later.some((x) => x.watch?.half === w.half)) return;
    const setter = later.filter((x) => sets(x, w.half, status)).at(-1);
    const expected = setter ? sentValue(setter, w.half) : w.value;
    const cur = w.half === "status" ? item.fields?.[w.field] ?? null : item.state;
    if (cur === (expected ?? null)) return;
    change.workflow = { half: w.half, ...(w.field ? { field: w.field } : {}), from: expected ?? null, to: cur, at: snap.syncedAt };
    noted.push({ change: change.id, item: change.item, did: w.half === "status" ? `${w.field} ${expected ?? "none"} → ${cur ?? "none"}` : cur === "closed" ? "closed it" : cur === "open" ? "reopened it" : cur });
  });
  return noted.length > 0;
  });
  return noted;
}

/**
 * After an undo: the step a Project's workflow took after the change (its
 * `workflow`), put back while the other half is still what the workflow
 * made it. {also: what it did, in words; notes: the same as codes, for the
 * page to say in its own words; after: the half as it is left}.
 */
async function putWorkflowBack(c, item, change) {
  const w = change.workflow;
  if (!w || !HALVES.includes(w.half) || item.kind === "draft") return { also: [], notes: [] };
  const words = w.half === "status" ? `${w.field} ${w.to ?? "none"} → ${w.from ?? "none"}` : w.from === "open" ? "reopened" : "closed";
  try {
    const n = await readNow(c, item);
    if (w.half === "status") {
      const f = c.snap.project?.fields.find((x) => x.name === w.field);
      const cur = n.projectItem?.values?.[w.field]?.value ?? null;
      if (!f || !n.projectItem || cur !== w.to) return { also: [], notes: [] };
      if (w.from !== null && f.type === "single" && !f.options.some((o) => o.name === w.from)) return { also: [], notes: [] };
      await KINDS.field.send(c, n, cur, w.from, item, { field: w.field });
      if (c.snap.items[item.key]) KINDS.field.patch(c.snap.items[item.key], w.from, { field: w.field });
      return { also: [`${words}, as it was (the Project had moved it)`], notes: [{ code: "workflow-status", field: w.field, from: w.to ?? null, to: w.from ?? null }], after: { half: "status", value: w.from } };
    }
    if (n.state !== w.to || !["open", "closed"].includes(w.from) || w.from === w.to || n.state === "merged") return { also: [], notes: [] };
    await toState(c, n, { state: w.from });
    if (c.snap.items[item.key]) Object.assign(c.snap.items[item.key], { state: w.from, reason: null, closedAt: w.from === "open" ? null : now() });
    return { also: [`${words}, as it was (the Project had ${w.from === "open" ? "closed" : "reopened"} it)`], notes: [{ code: "workflow-state", to: w.from }], after: { half: "state", value: w.from } };
  } catch (e) {
    if (!(e instanceof GhError || e instanceof Fail)) throw e;
    return { also: [`${words} not put back: ${e.message}`], notes: [{ code: "workflow-not-back", half: w.half, ...(w.half === "status" ? { field: w.field, from: w.to ?? null, to: w.from ?? null } : { to: w.from }), words: e.message }] };
  }
}

// ---- the log ----

export class Changes {
  constructor(id) {
    this.file = path.join(dataDir(id), "changes.json");
  }
  load() {
    const v = readJson(this.file);
    return v && Array.isArray(v.list) ? v : { next: 1, list: [] };
  }
  save(v) {
    atomicWrite(this.file, JSON.stringify(v, null, 2));
  }
  /** Reads the log, lets `fn` change it (no waiting in it), writes it back: under the file's lock, as the page's and the agent's processes both write it. */
  change(fn) {
    return withLock(this.file, () => {
      const v = this.load();
      const r = fn(v);
      if (r !== false) this.save(v);
      return r;
    });
  }
  /** A new record, its id given under the lock, with who it was made as (`as`: Undo goes only as that login). */
  add(record) {
    const who = madeAs();
    if (who && !record.as) record.as = who;
    return this.change((v) => {
      record.id = `c${v.next}`;
      v.next += 1;
      v.list.push(record);
      return record;
    });
  }
  get(id) {
    const c = this.load().list.find((x) => x.id === id);
    if (!c) throw new Fail("NotFound", `no change ${id}`);
    return c;
  }
}

// ---- who pointed at what ----

/**
 * What a batch may touch: the comment it is `for` (its thread, the items it
 * points at and those the person names in it), or the chat. Null `keys`: the
 * chat (any item of the project, at most CHAT_MAX). `refuse`: why nothing may.
 */
export function scopeOf(entry, snap, comments, forWhat) {
  if (forWhat === "chat") return { kind: "chat", keys: null, for: "chat" };
  const word = String(forWhat ?? "").trim();
  if (!word) return { refuse: 'no "for": name the comment the person wrote (its id, or "comment <n>"), or "chat"' };
  let thread = null;
  const data = comments.load(entry);
  const n = /^(?:comment\s*)?#?(\d{1,6})$/i.exec(word);
  thread = n ? data.threads.find((t) => t.n === Number(n[1])) : data.threads.find((t) => t.id === word);
  if (!thread) return { refuse: `"${word}" is no comment of this project` };
  if (thread.resolved) return { refuse: `comment ${thread.n} is resolved` };
  if (!thread.sent) return { refuse: `comment ${thread.n} has not been sent by the person: it is their draft` };
  // A comment on a proposal asks to change that proposal: it points at no item, so what it asks of one is proposed again (`replaces`, `withdraw` act at once).
  if (thread.anchor?.proposal) return { kind: "comment", keys: new Set(), thread, about: thread.anchor.proposal.id, for: { thread: thread.id, n: thread.n } };
  const keys = new Set((thread.anchor?.items ?? []).map((i) => i.key));
  for (const m of thread.messages) if (m.from === "user") for (const k of namedIn(snap, m.text)) keys.add(k);
  return { kind: "comment", keys, thread, for: { thread: thread.id, n: thread.n } };
}

const itemWord = (op) => (typeof op?.item === "string" || typeof op?.item === "number" ? String(op.item) : "");

/**
 * Sends one change of the kinds DIRECT names on one item, from `apply` or
 * from the page (a proposal the person sent): prepares it, reads the item
 * again, sends what is not so already, records it in the change log (`by`,
 * `for`, and the proposal it came from) and patches the snapshot's item.
 * {change} (the record), or {unchanged, what}. Throws Fail ("Invalid": it
 * cannot be sent) or GhError. An answer lost on the way: the item is read
 * again, and when it has what was sent the change is recorded; else a
 * GhError of kind "lost".
 */
export async function sendDirect(c, entry, item, kind, rawOp, { by, for: forWhat, proposal = null, mark = null }) {
  const K = KINDS[kind];
  if (!K.kinds.includes(item.kind)) throw new Fail("Invalid", `${kind} does not apply to ${item.kind === "draft" ? "a draft" : item.kind === "pr" ? "a pull request" : "an issue"}`, { hold: "not-applicable" });
  const op = await K.prepare(c, rawOp, item);
  const n = await readNow(c, item);
  if (REPO_SIDE.includes(kind) && n.repoArchived) throw new Fail("Invalid", `${item.repo} is archived: GitHub does not let its issues and pull requests change`, { hold: "archived" });
  if (["field", "archive", "unarchive"].includes(kind) && !n.projectItem) throw new Fail("Invalid", `${shortRef(item)} is not in the Project`, { hold: "not-in-project" });
  if (kind === "add-to-project" && n.projectItem) return { unchanged: true, what: n.projectItem.archived ? "already in the Project, archived (unarchive brings it back)" : "already in the Project" };
  const from = K.value(n, op);
  const to = K.target(op);
  if (same(from, to)) return { unchanged: true, what: `${K.what(from, to, op) || kind}: already so` };
  // Sent over what the person was shown only (Review's Move these: `from`): changed on GitHub since, it is not sent.
  if (rawOp && Object.hasOwn(rawOp, "from") && !same(from, rawOp.from ?? null)) throw new Fail("Invalid", `${shortRef(item)} changed on GitHub since it was shown (${K.what(rawOp.from ?? null, from, op) || kind}): not sent over that`, { hold: "changed" });
  const change = { id: null, at: null, by, for: forWhat, item: item.key, title: item.title, do: kind, op, from, to, what: K.what(from, to, op), undone: null, ...(proposal ? { proposal } : {}), ...(mark ? { mark } : {}) };
  const watch = watchOf(c, n, kind, op);
  if (watch) change.watch = watch;
  try {
    await K.send(c, n, from, to, item, op, change);
  } catch (e) {
    if (!(e instanceof GhError) || e.kind !== "lost") throw e;
    // No answer: what GitHub has now says whether it was made. These changes are so or not; sending one again changes nothing more.
    const again = await readNow(c, item);
    if (!same(K.value(again, op), to)) throw e;
    change.lost = true;
  }
  change.at = now();
  new Changes(entry.id).add(change);
  if (c.snap.items[item.key]) K.patch(c.snap.items[item.key], to, op, change, from);
  return { change };
}

/**
 * Sends a batch: {for, ops: [{do, item, …}]}. Answers {done, waiting,
 * refused, failed, undo}: `done` what was sent (each with its change's id)
 * or was so already (`unchanged`), `waiting` what was proposed (each with
 * its proposal's id and why it waits: the person sends it from the page),
 * `refused` what was neither and why, `failed` what GitHub turned down.
 * `by`: "agent" or "page".
 */
export async function apply(entry, snap, comments, plan, opts = {}) {
  return withAccount(entry, () => oneBatch(() => applyAs(entry, snap, comments, plan, opts)));
}
async function applyAs(entry, snap, comments, plan, { by = "agent" } = {}) {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.ops)) throw new Fail("Invalid", 'the batch is {"for": …, "ops": [{"do": …, "item": …}, …]}');
  if (plan.ops.length > MAX_OPS) throw new Fail("Invalid", `at most ${MAX_OPS} ops at once`);
  const out = { done: [], waiting: [], refused: [], failed: [], undo: [] };
  const scope = scopeOf(entry, snap, comments, plan.for);
  const refuse = (i, op, why) => out.refused.push({ op: i, do: op?.do ?? null, item: itemWord(op) || null, why });
  const finish = () => {
    out.refused.sort((a, b) => a.op - b.op);
    if (!out.waiting.length) delete out.waiting;
    return out;
  };
  if (scope.refuse) {
    plan.ops.forEach((op, i) => refuse(i, op, scope.refuse));
    return finish();
  }
  // Said in the person's name (or not to be taken back): at most PERSON_MAX in one batch, or none of the batch goes.
  const said = plan.ops.filter((op) => PERSON.includes(op?.do) || OWN_KINDS.includes(op?.do)).length;
  if (said > PERSON_MAX) {
    plan.ops.forEach((op, i) => refuse(i, op, `${said} things said in the person's name in one batch, and at most ${PERSON_MAX} go in one: nothing of this batch was proposed or sent. Ask the person which to propose first, and propose them in smaller batches`));
    return finish();
  }
  const store = new Proposals(entry.id);
  // First what may go now, and what is proposed: the kind, the item, whether it was pointed at, what it waits for.
  const ready = [];
  const proposed = [];
  const refs = new Map(); // a new issue's `ref` in this batch → its op's index
  plan.ops.forEach((op, i) => {
    const kind = typeof op?.do === "string" ? op.do : "";
    if (kind === "withdraw") return proposed.push({ i, op, kind });
    if (NOT_YET[kind]) return refuse(i, op, `${NOT_YET[kind]}: ${LATER_WHY}`);
    if (OTHER_NAME[kind]) return refuse(i, op, `"${kind}" is not a change of its own here: use ${OTHER_NAME[kind]}`);
    if (op?.ref !== undefined && kind !== "new-issue") return refuse(i, op, 'only a "new-issue" takes a "ref" (what later ops of the batch name it by)');
    if (op?.ref !== undefined) {
      if (typeof op.ref !== "string" || !op.ref.trim()) return refuse(i, op, '"ref" is a word that later ops name this new issue by');
      if (refs.has(op.ref)) return refuse(i, op, `"ref" ${op.ref} is taken by op ${refs.get(op.ref)} of this batch`);
    }
    if (PERSON.includes(kind)) {
      if (op.ref !== undefined) refs.set(op.ref, i);
      return proposed.push({ i, op, kind });
    }
    // What cannot be taken back: kept for the person, whose own button alone sends it.
    if (OWN_KINDS.includes(kind)) return proposed.push({ i, op, kind, why: OWN_WHY, reason: { code: "own" } });
    if (!DIRECT.includes(kind)) return refuse(i, op, kind ? `"${kind}" is not a change made from here` : 'no "do": each op says what change it is');
    const item = findItem(snap, itemWord(op));
    if (!item) return refuse(i, op, `${itemWord(op) || "no item"} is not an item of this project (sync, or open its repo)`);
    if (!KINDS[kind].kinds.includes(item.kind)) return refuse(i, op, `${kind} does not apply to ${item.kind === "draft" ? "a draft" : item.kind === "pr" ? "a pull request" : "an issue"}`);
    if (REPO_SIDE.includes(kind) && item.repo && snap.repos?.[item.repo]?.archived) return refuse(i, op, `${item.repo} is archived: GitHub does not let its issues and pull requests change (a Project's fields of them still can)`);
    const waitsFor = refsIn(op);
    if (waitsFor.length) return proposed.push({ i, op, kind, item, why: `waits for ${waitsFor.map((x) => `the new issue ${x}`).join(", ")}, which is not on GitHub yet`, reason: { code: "waits-new" } });
    if (op.replaces !== undefined) return proposed.push({ i, op, kind, item });
    if (scope.about) return proposed.push({ i, op, kind, item, why: `comment ${scope.thread.n} is about proposal ${scope.about}, and points at no item: what it asks is proposed, for the person to apply`, reason: { code: "about-proposal", comment: scope.thread.n, proposal: scope.about } });
    if (scope.keys && !scope.keys.has(item.key)) return proposed.push({ i, op, kind, item, why: `comment ${scope.thread.n} does not point at ${shortRef(item)}`, reason: { code: "not-pointed", comment: scope.thread.n } });
    ready.push({ i, op, item, kind });
  });
  if (scope.kind === "chat") {
    const keys = [...new Set(ready.map((r) => r.item.key))];
    if (keys.length > CHAT_MAX) {
      for (const r of ready.splice(0)) proposed.push({ ...r, why: `said in the chat: ${keys.length} items at once, and at most ${CHAT_MAX} go at once from the chat`, reason: { code: "chat-many", count: keys.length, max: CHAT_MAX } });
      proposed.sort((a, b) => a.i - b.i);
    }
  }
  const c = { snap, repoIds: new Map(), users: new Map() };
  // The proposals, in the order of the batch: checked against GitHub's names and kept; nothing is sent.
  if (proposed.length) {
    const got = await propose(c, entry, store, proposed, { scope, refs, by });
    out.waiting.push(...got.waiting);
    for (const x of got.refused) refuse(x.i, x.op, x.why);
    if (got.withdrawn.length) out.withdrawn = got.withdrawn;
  }
  for (const r of ready) {
    try {
      const got = await sendDirect(c, entry, r.item, r.kind, r.op, { by, for: scope.for });
      if (got.unchanged) out.done.push({ op: r.i, item: r.item.key, what: got.what, unchanged: true });
      else {
        out.done.push({ op: r.i, item: r.item.key, what: got.change.what, change: got.change.id });
        out.undo.push(got.change.id);
      }
    } catch (e) {
      if (e instanceof Fail && e.code === "Invalid") refuse(r.i, r.op, e.message);
      else if (e instanceof GhError || e instanceof Fail) out.failed.push({ op: r.i, item: r.item.key, why: e.message, ...(e.fix ? { fix: e.fix } : {}) });
      else throw e;
    }
  }
  if (out.done.some((d) => d.change)) saveSnapshot(entry.id, snap);
  return finish();
}

/**
 * Puts a change back: reads the item again, and when it still has what was
 * sent, sends what it had before (a new change, `undoOf` the first), and the
 * step a Project's workflow was seen taking after it (`also`). When it has
 * changed since: {refused: why}, and nothing is sent.
 */
/** The changes this process is putting back now (`<log file>|<id>`). */
const UNDOING = new Set();
/** Who a change is made as, kept on it: {login, via?, source?}, or null outside a project's account. */
export function madeAs() {
  const a = current();
  return a?.login ? { login: a.login, ...(a.via === "gh" ? { via: "gh", source: a.source ?? null } : {}) } : null;
}
/** Being put back by a process that still runs it (this one's own: only while it does). */
const undoingNow = (change, file) => Boolean(change.undoing) && (change.undoing.pid === process.pid ? UNDOING.has(`${file}|${change.id}`) : alive(change.undoing.pid));

/**
 * Puts a change back (the page's Undo, the agent's `undo`). It is claimed
 * first, in one step under the log's lock (`undoing`): of two Undos of the
 * same change at once, from any processes, only the one that claimed it
 * does it; the other is refused.
 */
export async function undo(entry, snap, id, opts = {}) {
  return withAccount(entry, () => oneBatch(() => undoAs(entry, snap, id, opts)));
}
async function undoAs(entry, snap, id, { by = "agent" } = {}) {
  const log = new Changes(entry.id);
  const mark = `${log.file}|${id}`;
  const claim = log.change((v) => {
    const change = v.list.find((x) => x.id === id);
    if (!change) throw new Fail("NotFound", `no change ${id}`);
    if (change.undoOf) return { refused: `${id} is itself the undo of ${change.undoOf}: an undo is not undone (send the change again instead)`, code: "undo-of-undo" };
    if (change.undone) return { refused: `${id} was put back already (${change.undone.by})`, code: "undone" };
    // What cannot be taken back (a merge, a deleted issue…), or a draft made an issue: no way back on GitHub.
    if (change.noUndo) return { refused: change.noUndo, code: change.noUndoCode ?? "no-undo" };
    if (undoingNow(change, log.file)) return { refused: `${id} is being put back already`, code: "undoing" };
    // Made as another login than the project goes as now: not put back as this one (GitHub may let it delete another's comment).
    const nowAs = current()?.login ?? null;
    if (change.as?.login && nowAs && !sameLogin(change.as.login, nowAs)) return { refused: `${id} was made as ${change.as.login}, and the project goes as ${nowAs} now: not put back. Open the project as ${change.as.login} again to put it back, or put it back on GitHub.`, code: "account", was: change.as.login, now: nowAs };
    change.undoing = { at: now(), pid: process.pid };
    UNDOING.add(mark);
    return { change: JSON.parse(JSON.stringify(change)) };
  });
  if (claim.refused) return { refused: claim.refused, code: claim.code, change: id, ...(claim.was ? { was: claim.was, now: claim.now } : {}) };
  try {
    return await undoClaimed(entry, snap, claim.change, { by });
  } finally {
    UNDOING.delete(mark);
    log.change((v) => {
      const change = v.list.find((x) => x.id === id);
      if (change?.undoing?.pid !== process.pid) return false;
      delete change.undoing;
    });
  }
}

async function undoClaimed(entry, snap, change, { by }) {
  const log = new Changes(entry.id);
  const id = change.id;
  if (PERSON.includes(change.do)) return undoSaid(entry, snap, change, { by });
  const K = KINDS[change.do];
  const item = snap.items[change.item] ?? (change.item.startsWith("draft:") ? { key: change.item, kind: "draft", title: change.title } : { key: change.item, kind: "issue", repo: change.item.split("#")[0], number: Number(change.item.split("#")[1]), title: change.title });
  const c = { snap, repoIds: new Map(), users: new Map() };
  const n = await readNow(c, item);
  const current = K.value(n, change.op);
  // Closed or open is what close and reopen made; GitHub says REOPENED of a reopened issue, which is not what it had.
  const still = ["close", "reopen"].includes(change.do) ? current?.state === change.to?.state : same(current, change.to);
  if (!still) {
    return { refused: `${shortRef(item)} is no longer what ${id} made it (now ${JSON.stringify(current)}, it sent ${JSON.stringify(change.to)}): left as it is`, code: "changed", change: id, now: current };
  }
  if (change.do === "add-to-project" && !n.projectItem) return { refused: `${shortRef(item)} is no longer in the Project`, code: "not-in-project", change: id };
  await K.send(c, n, current, change.from, item, change.op, null);
  const { also, notes, after } = await putWorkflowBack(c, item, change);
  // An undo is a change too, which a workflow may answer: what the other half should be after it (after the step put back, if any).
  const watch = watchOf(c, n, change.do, change.op);
  if (watch && after?.half === watch.half) watch.value = after.value;
  const back = { id: null, at: now(), by, ...(madeAs() ? { as: madeAs() } : {}), for: { undo: id }, item: change.item, title: change.title, do: change.do, op: change.op, from: current, to: change.from, what: `undo ${id}: ${K.what(current, change.from, change.op)}${also.length ? ` (also: ${also.join("; ")})` : ""}`, undone: null, undoOf: id, ...(also.length ? { also, notes } : {}), ...(watch ? { watch } : {}) };
  log.change((v) => {
    back.id = `c${v.next}`;
    v.next += 1;
    v.list.push(back);
    const first = v.list.find((x) => x.id === id);
    first.undone = { at: back.at, by: back.id };
  });
  if (snap.items[change.item]) {
    K.patch(snap.items[change.item], change.from, change.op, change, current);
    saveSnapshot(entry.id, snap);
  }
  return { undone: id, change: back.id, what: back.what, ...(also.length ? { also, notes } : {}) };
}
