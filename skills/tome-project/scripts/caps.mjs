// What a GitHub has: github.com has everything tome-project asks for; a
// GitHub Enterprise Server has what its version has (and `*.ghe.com` is
// asked too, once). GitHub turns a whole query down when it names a field
// the server does not have, so a query is trimmed to the host before it is
// sent (`fit`): the fields of a capability it lacks are cut, with the
// variables and fragments only they used. On github.com nothing is cut, and
// the query is the very text written here.
//
// Pure: no gh, no files. host.mjs asks a host once (CAPS_QUERY, 1 point) and
// keeps the answer a day.

/** Each capability: what a person is told the host lacks. */
export const CAP_WORDS = {
  subIssues: "sub-issues",
  issueTypes: "issue types",
  blockedBy: "blockers (blocked by)",
  duplicate: "closing an issue as a duplicate",
  closedByPrs: "the pull requests that close an issue",
  itemsQuery: "filtering a Project's items by a saved view",
  archivedStates: "a Project's archived items asked apart",
  statusUpdates: "a Project's status updates",
  viewFields: "a saved view's sort and grouping",
};
export const CAPS = Object.keys(CAP_WORDS);
/** github.com: all of them. */
export const ALL = Object.freeze(Object.fromEntries(CAPS.map((c) => [c, true])));

/**
 * One query that tells them all (1 point). GitHub lets each introspection
 * list field be used at most twice in a query: `fields` and `args` twice,
 * `enumValues` and `inputFields` once; a type asked by name alone is not
 * counted.
 */
export const CAPS_QUERY = `query Capabilities {
  rateLimit { cost remaining limit resetAt }
  issue: __type(name: "Issue") { fields { name args { name } } }
  project: __type(name: "ProjectV2") { fields { name args { name } } }
  reason: __type(name: "IssueStateReason") { enumValues { name } }
  closeIssue: __type(name: "CloseIssueInput") { inputFields { name } }
  statusUpdate: __type(name: "ProjectV2StatusUpdate") { name }
  viewSort: __type(name: "ProjectV2SortByField") { name }
}`;

/** What the answer of CAPS_QUERY says: {projects, …each capability}. `projects` false: no GitHub Projects there at all. */
export function capsFrom(data) {
  const issue = new Map((data?.issue?.fields ?? []).map((f) => [f.name, (f.args ?? []).map((a) => a.name)]));
  const project = new Map((data?.project?.fields ?? []).map((f) => [f.name, (f.args ?? []).map((a) => a.name)]));
  const reasons = (data?.reason?.enumValues ?? []).map((v) => v.name);
  const close = (data?.closeIssue?.inputFields ?? []).map((f) => f.name);
  const has = (m, ...names) => names.every((n) => m.has(n));
  const items = project.get("items") ?? [];
  return {
    projects: Boolean(data?.project),
    subIssues: has(issue, "subIssues", "parent", "subIssuesSummary"),
    issueTypes: has(issue, "issueType"),
    blockedBy: has(issue, "blockedBy", "blocking", "issueDependenciesSummary"),
    duplicate: reasons.includes("DUPLICATE") && close.includes("duplicateIssueId") && (issue.get("stateReason") ?? []).includes("enableDuplicate"),
    closedByPrs: has(issue, "closedByPullRequestsReferences"),
    itemsQuery: items.includes("query"),
    archivedStates: items.includes("archivedStates"),
    statusUpdates: Boolean(data?.statusUpdate) && project.has("statusUpdates"),
    viewFields: Boolean(data?.viewSort),
  };
}

/** What a host lacks, by name: [] on github.com. */
export const lacking = (caps) => (caps ? CAPS.filter((c) => caps[c] === false) : []);

/**
 * The parts of the queries each capability names, where each starts: a
 * field with its selection set (cut to its closing brace), or an argument
 * (`swap`: the text put in its place).
 */
const CUTS = {
  subIssues: ["parentIssue: parent {", "subs: subIssues(", "parent { number title repository", "parent { id number repository", "subIssuesSummary {", "subIssues { totalCount"],
  issueTypes: ["issueType {", "issueTypes(first:"],
  blockedBy: ["issueDependenciesSummary {", "blockers: blockedBy(", "blocks: blocking(", "blockedBy(first: 50) {"],
  closedByPrs: ["prs: closedByPullRequestsReferences(", "closedByPullRequestsReferences(first: 5,"],
  archivedStates: ["archived: items(first: 100, archivedStates:"],
  statusUpdates: ["statusUpdates(first:"],
  viewFields: ["sortByFields(", "groupByFields(", "verticalGroupByFields("],
};
const SWAPS = {
  duplicate: [["stateReason(enableDuplicate: true)", "stateReason"]],
};

/** The index of the brace that closes the one at `open`. */
function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Cuts every field that starts with `marker`, its selection set and the space before it. */
function cut(text, marker) {
  for (let at = text.indexOf(marker); at >= 0; at = text.indexOf(marker, at)) {
    const open = text.indexOf("{", at);
    const end = open < 0 ? -1 : closing(text, open);
    if (end < 0) break;
    let from = at;
    while (from > 0 && /[ \t]/.test(text[from - 1])) from--;
    if (from > 0 && text[from - 1] === "\n") from--;
    text = text.slice(0, from) + text.slice(end + 1);
    at = from;
  }
  return text;
}

/** The fragments no longer spread, and the variables no longer used, go too: GitHub turns down a query with either. */
function tidy(text) {
  for (let again = true; again; ) {
    again = false;
    for (const m of [...text.matchAll(/(^|\n)fragment (\w+) on \w+ \{/g)]) {
      const name = m[2];
      if (new RegExp(`\\.\\.\\.${name}\\b`).test(text)) continue;
      const start = m.index + m[1].length;
      const end = closing(text, text.indexOf("{", start));
      text = text.slice(0, m.index) + text.slice(end + 1);
      again = true;
      break;
    }
  }
  const head = /^(\s*(?:query|mutation)\s+\w+\s*\()([^)]*)\)/.exec(text);
  if (head) {
    const body = text.slice(head[0].length);
    const kept = head[2]
      .split(",")
      .map((v) => v.trim())
      .filter((v) => {
        const name = /^\$(\w+)/.exec(v)?.[1];
        return name && new RegExp(`\\$${name}\\b`).test(body);
      });
    text = kept.length ? `${head[1]}${kept.join(", ")})${body}` : `${head[1].replace(/\s*\($/, "")}${body}`;
  }
  return text;
}

/** A query as a host with these capabilities takes it: the very same text when it lacks nothing. */
export function fit(query, caps) {
  const lacks = lacking(caps);
  if (!lacks.length) return query;
  let text = query;
  for (const c of lacks) {
    for (const m of CUTS[c] ?? []) text = cut(text, m);
    for (const [from, to] of SWAPS[c] ?? []) text = text.split(from).join(to);
  }
  return text === query ? query : tidy(text);
}

/** The variables a query declares: those sent with it (a host's query may have fewer). */
export function declared(query) {
  const head = /^\s*(?:query|mutation)\s+\w+\s*\(([^)]*)\)/.exec(query);
  return new Set(head ? [...head[1].matchAll(/\$(\w+)/g)].map((m) => m[1]) : []);
}
