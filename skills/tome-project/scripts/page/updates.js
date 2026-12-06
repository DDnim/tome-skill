// A GitHub Project's status updates, the GitHub a project is on and the
// login it goes as, as the page shows them: no DOM. Every word through `t`.

/** A status, in the person's language: GitHub's five, or none. */
export function statusText(status, t) {
  if (status === "on-track") return t("On track");
  if (status === "at-risk") return t("At risk");
  if (status === "off-track") return t("Off track");
  if (status === "complete") return t("Complete");
  if (status === "inactive") return t("Inactive");
  return t("No status");
}
/** Its pill's color. */
export const statusClass = (status) => ({ "on-track": "ok", complete: "ok", "at-risk": "risk", "off-track": "bad" })[status] ?? "none";

/** Whole days since a time. */
export const daysSince = (iso, at = Date.now()) => (iso ? Math.max(0, Math.floor((at - Date.parse(iso)) / 864e5)) : 0);

/** The line under a status update's head: who, how long ago, its start and target. */
export function updateLine(u, { t, day, at = Date.now() }) {
  const n = daysSince(u.at, at);
  const when = n === 0 ? t("today") : n === 1 ? t("yesterday") : t("{n} days ago", { n });
  return [u.by, when, u.start ? t("start {date}", { date: day(u.start) }) : "", u.target ? t("target {date}", { date: day(u.target) }) : ""].filter(Boolean).join(" · ");
}

/** The first lines of a body (Markdown shown as its text), and whether there is more. */
export function firstLines(body, n = 3) {
  const lines = String(body ?? "").replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim());
  return { text: lines.slice(0, n).join("\n"), more: lines.length > n };
}

/** What the page says of a status update the agent proposed: its head line. */
export function draftLine(x, { t, day }) {
  const c = x.content ?? {};
  return [t("drafted by the agent"), t("not on GitHub until you apply it"), c.start ? t("start {date}", { date: day(c.start) }) : "", c.target ? t("target {date}", { date: day(c.target) }) : ""].filter(Boolean).join(" · ");
}

/** The login a project goes as and its host (said only when it is not github.com); `from`: where gh's own account comes from (`$GH_TOKEN`), when it goes as that. */
export function whoOf(host, viewer) {
  const login = host?.login ?? viewer ?? null;
  const name = host?.name && host.name !== "github.com" ? host.name : null;
  const from = host?.via === "gh" ? (/^(?:GH|GITHUB)_(?:ENTERPRISE_)?TOKEN$/.test(String(host.source ?? "")) ? `$${host.source}` : "gh") : null;
  return { login, host: name, from };
}

/** What a project's account is said as: `monalisa`, `monalisa ($GH_TOKEN)`, `monalisa (gh's own)`. */
export function whoText(w, t) {
  if (!w?.login) return "?";
  if (!w.from) return w.login;
  return w.from === "gh" ? t("{login} (gh's own)", { login: w.login }) : `${w.login} (${w.from})`;
}

/**
 * What the page says when GitHub could not be read for want of a login or
 * the project scope, for the account it went as (`error.who`): {login, host,
 * active (gh's active login there, when it is another), source (a token
 * variable)}.
 */
export function loginWords(error, t) {
  const who = error?.who ?? {};
  if (error?.kind === "scope") {
    if (who.source) return t("Reading a GitHub Project needs the project scope, which the token in ${name} ({login}) does not have: give that token the project scope, or log gh in and open the project with --as.", { name: who.source, login: who.login ?? "?" });
    if (who.login && who.active) return t("Reading a GitHub Project needs the project scope, which gh's login {login} does not have yet. gh refreshes only the active account on {host} ({active}): in a terminal, switch gh to {login}, refresh, and switch back to {active}:", { login: who.login, host: who.host, active: who.active });
    if (who.login) return t("Reading a GitHub Project needs the project scope, which gh's login {login} does not have yet. Run it once in a terminal:", { login: who.login });
    return t("Reading a GitHub Project needs the project scope, which gh's login does not have yet. Run it once in a terminal:");
  }
  if (who.other) return t("This project goes as {login} by ${name}, and {name} here holds {other}'s token: nothing read here was kept. Stop the page and open the project again from the shell it was opened in; or open it again here without --as to have it go as {other} from now on.", { login: who.login ?? "?", name: who.source, other: who.other });
  if (who.absent) return t("This project goes as {login} by ${name}, and {name} is not set where the page runs: nothing is read or sent. Start the page from a shell where {name} is set (stop it, then open the project there), or open the project with --as one of gh's logins.", { login: who.login ?? "?", name: who.source });
  if (who.source && !who.login) return t("{host} does not take the token in ${name}: set it to a good token, or unset it and log gh in.", { host: who.host ?? "GitHub", name: who.source });
  if (who.login) return t("gh has no login as {login} on {host}: nothing was sent. Run it once in a terminal:", { login: who.login, host: who.host });
  if (who.host && who.host !== "github.com") return t("gh is not logged in to {host}. Run it once in a terminal:", { host: who.host });
  return t("gh is not logged in to GitHub. Run it once in a terminal:");
}

/** What a GitHub lacks, one capability, in the person's language. */
export function capText(cap, t) {
  if (cap === "subIssues") return t("sub-issues");
  if (cap === "issueTypes") return t("issue types");
  if (cap === "blockedBy") return t("blockers");
  if (cap === "duplicate") return t("closing as a duplicate");
  if (cap === "closedByPrs") return t("the pull requests that close an issue");
  if (cap === "itemsQuery") return t("filtering by a saved view");
  if (cap === "archivedStates") return t("archived items read apart");
  if (cap === "statusUpdates") return t("status updates");
  if (cap === "viewFields") return t("a saved view's sort and grouping");
  return cap;
}

/** Review's note of what this GitHub lacks: null on one that lacks nothing. */
export function lacksNote(host, t) {
  const lacks = host?.lacks ?? [];
  if (!lacks.length) return null;
  return t("{host} has no {what}: what needs them is refused here, with that reason.", { host: host.name, what: lacks.map((c) => capText(c, t)).join(t(", ")) });
}

/** Why a saved view is not asked on this GitHub, or null when it can be. */
export function viewRefused(host, t) {
  return (host?.lacks ?? []).includes("itemsQuery") ? t("{host} cannot filter by a saved view (GitHub Enterprise Server adds it in 3.20): its views are listed, and open on GitHub.", { host: host.name }) : null;
}

/** The facts Review gives for an old status update, in the person's language. */
export function oldUpdateText(f, { t, day }) {
  const u = f.update ?? {};
  return t("The last one says {status}, from {date}. Since then {closed} items were closed, and {open} are open.", { status: statusText(u.status, t), date: day(u.at), closed: f.closedSince?.length ?? 0, open: f.open ?? 0 });
}
