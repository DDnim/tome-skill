// The made-up GitHub the tests read through the fake gh: two repos of octo-org
// and one Project, with every kind of trouble the review rules look for.
// Everything here is invented, in the shape GitHub answers.

const DAY = 24 * 3600 * 1000;

export function makeWorld(at = Date.now()) {
  const ago = (days) => new Date(at - days * DAY).toISOString();
  const ahead = (days) => new Date(at + days * DAY).toISOString();
  const date = (days) => ahead(days).slice(0, 10);
  const issue = (number, title, days, extra = {}) => ({ number, title, state: "OPEN", author: "monalisa", createdAt: ago(days + 1), updatedAt: ago(days), labels: [], assignees: [], milestone: null, type: null, parent: null, blockedBy: [], body: "", thread: [], ...extra });
  const pull = (number, title, days, extra = {}) => ({ number, title, state: "OPEN", isDraft: false, author: "monalisa", createdAt: ago(days + 1), updatedAt: ago(days), labels: [], assignees: [], milestone: null, base: "main", head: `topic-${number}`, files: [{ path: "README.md", additions: 3, deletions: 1 }], mergeable: "MERGEABLE", reviewDecision: null, reviewRequests: [], reviews: [], threads: [], closes: [], checks: [{ name: "test", workflow: "CI", status: "COMPLETED", conclusion: "SUCCESS", jobId: 100 + number }], body: "", thread: [], ...extra });
  return {
    viewer: "monalisa",
    scopes: ["repo"],
    rate: { remaining: 4900, limit: 5000, resetAt: ahead(1 / 24) },
    cwdRepo: "octo-org/app",
    users: ["monalisa", "hubot", "octocat", "octo-user"],
    jobLogs: {
      9001: [
        "2026-01-05T10:00:00.0000000Z ##[group]Run npm test",
        "2026-01-05T10:00:00.1000000Z npm test",
        "2026-01-05T10:00:00.2000000Z ##[endgroup]",
        "2026-01-05T10:00:03.0000000Z \u001b[31m✖ speaker view keeps its size (12ms)\u001b[0m",
        "2026-01-05T10:00:03.1000000Z   AssertionError: 1280 !== 960",
        "2026-01-05T10:00:03.2000000Z ##[error]Process completed with exit code 1.",
        "2026-01-05T10:00:04.0000000Z Post job cleanup.",
        "2026-01-05T10:00:04.1000000Z Cleaning up orphan processes",
      ].join("\n"),
    },
    // A whole job's log, only from `gh api …/logs` (another gh would have it from run view too).
    apiLogs: {
      9002: ["2026-01-05T10:00:00.0000000Z \u001b[1mnode --test\u001b[0m", "2026-01-05T10:00:02.0000000Z timeout after 30s", "2026-01-05T10:00:02.1000000Z ##[error]The operation was canceled."].join("\n"),
    },
    repos: {
      "octo-org/app": {
        defaultBranch: "main",
        mainChecks: "SUCCESS",
        release: { tagName: "v0.8.0", publishedAt: ago(10), url: "https://github.com/octo-org/app/releases/tag/v0.8.0" },
        labels: [
          { name: "bug", color: "d73a4a" },
          { name: "enhancement", color: "a2eeef" },
          { name: "docs", color: "0075ca" },
          { name: "chore", color: "cfd3d7" },
          { name: "dependencies", color: "0366d6" },
        ],
        milestones: [
          { number: 3, title: "v0.9", dueOn: ahead(5) },
          { number: 4, title: "v1.0", dueOn: ahead(40) },
        ],
        issueTypes: [{ name: "Bug" }, { name: "Feature" }, { name: "Task" }],
        issues: [
          issue(71, "tome-md: render footnotes", 0.1, { author: "hubot", body: "Footnotes like [^1] show as text.", thread: [{ by: "hubot", at: ago(0.1), body: "Seen in the README of tome-md." }] }),
          issue(70, "tome-md: tables overflow on narrow screens", 2, { labels: ["bug"], milestone: "v1.0" }),
          issue(69, "tome-board: export the board as SVG", 20, { labels: ["enhancement"], assignees: ["monalisa"] }),
          issue(66, "share link returns 421 on iPhone Safari", 3, { labels: ["bug"], milestone: "v0.9", author: "octocat" }),
          issue(58, "share link gives 421 on iPhone Safari", 9, { labels: ["bug"], assignees: ["octocat"], author: "octo-user" }),
          issue(62, "tome-design: boards overlap after zooming out", 1, { labels: ["bug"], milestone: "v0.9", assignees: ["octocat"], type: "Bug", body: "At 25% the frames overlap.", thread: [{ by: "octocat", at: ago(1), body: "I have a fix in #64." }] }),
          issue(61, "tome-slides: speaker view forgets its window size", 2, { labels: ["bug"], milestone: "v0.9", assignees: ["monalisa"] }),
          issue(60, "tome-sheet: open .ods files", 16, { labels: ["enhancement"], assignees: ["octo-user"] }),
          issue(52, "tome-project: GitHub tasks on a page", 1, { labels: ["enhancement"], milestone: "v1.0", type: "Feature", assignees: ["monalisa"] }),
          issue(53, "tome-project: read a repo's issues", 4, { labels: ["enhancement"], parent: 52, state: "CLOSED", stateReason: "COMPLETED", closedAt: ago(4) }),
          issue(54, "tome-project: comments on a group", 1, { labels: ["enhancement"], parent: 52, blockedBy: [49], assignees: ["monalisa"] }),
          issue(49, "One command at the root runs every skill's tests", 5, { labels: ["chore"], milestone: "v1.0" }),
          issue(44, "CHANGELOG and version numbers", 6, { labels: ["docs"] }),
        ],
        pulls: [
          pull(72, "page-server: share over IPv6 tailnets", 1, { author: "hubot", createdAt: ago(4), reviewRequests: ["monalisa"], reviewDecision: "REVIEW_REQUIRED" }),
          pull(65, "tome-slides: speaker view keeps its window size", 0.5, {
            closes: [61],
            files: [
              { path: "skills/tome-slides/scripts/page/present.js", additions: 24, deletions: 6 },
              { path: "apps/slides/test/slides.test.js", additions: 30, deletions: 0 },
            ],
            checks: [
              { name: "test (20)", workflow: "CI", status: "COMPLETED", conclusion: "FAILURE", jobId: 9001, title: "Process completed with exit code 1.", startedAt: ago(0.51), completedAt: ago(0.5) },
              { name: "test (22)", workflow: "CI", status: "COMPLETED", conclusion: "FAILURE", jobId: 9002 },
              { name: "lint", workflow: "CI", status: "COMPLETED", conclusion: "SUCCESS", jobId: 9003 },
              { name: "build", workflow: "CI", status: "COMPLETED", conclusion: "SUCCESS", jobId: 9004 },
              { name: "e2e", workflow: "CI", status: "COMPLETED", conclusion: "FAILURE", jobId: 9005 },
              { context: "preview/deploy", state: "SUCCESS", description: "Preview ready" },
            ],
          }),
          pull(64, "tome-design: fit the frames when zooming out", 1, {
            author: "octocat",
            closes: [62],
            mergeable: "CONFLICTING",
            reviewDecision: "CHANGES_REQUESTED",
            reviews: [{ by: "monalisa", state: "CHANGES_REQUESTED", at: ago(1), body: "One thing about the zoom." }],
            threads: [{ path: "skills/tome-design/scripts/page/canvas.js", line: 88, comments: [{ by: "monalisa", at: ago(1), body: "Read the zoom after the resize, not before." }] }],
          }),
          pull(67, "docs: Japanese README for tome-video", 2, { author: "octo-user", reviewDecision: "APPROVED", reviews: [{ by: "monalisa", state: "APPROVED", at: ago(2) }] }),
          pull(68, "Bump esbuild from 0.24.0 to 0.25.0", 3, { author: "dependabot[bot]", labels: ["dependencies"] }),
          pull(63, "tome-slides: remember the speaker window", 2, { state: "MERGED", mergedAt: ago(2), closedAt: ago(2), closes: [61] }),
        ],
      },
      "octo-org/web": {
        private: true,
        defaultBranch: "main",
        mainChecks: "FAILURE",
        release: null,
        labels: [{ name: "bug", color: "d73a4a" }],
        milestones: [],
        issueTypes: [],
        issues: [
          issue(41, "Board: cards jump after a drag", 2, { labels: ["bug"] }),
          issue(40, "Settings: the language menu", 1, { author: "octo-user" }),
        ],
        pulls: [pull(42, "Board: keep the card under the pointer", 1, { isDraft: true, checks: [{ name: "test", workflow: "CI", status: "IN_PROGRESS", jobId: 142 }] })],
      },
    },
    projects: {
      "org:octo-org:7": {
        id: "PVT_roadmap7",
        number: 7,
        owner: "octo-org",
        ownerType: "org",
        title: "Tome skills roadmap",
        closed: false,
        workflows: { itemClosed: true, autoClose: true },
        repos: ["octo-org/app"],
        fields: [
          { id: "F_title", name: "Title", dataType: "TITLE" },
          { id: "F_status", name: "Status", dataType: "SINGLE_SELECT", options: [{ id: "O_todo", name: "Todo", color: "GRAY" }, { id: "O_prog", name: "In progress", color: "YELLOW" }, { id: "O_ready", name: "Ready", color: "BLUE" }, { id: "O_done", name: "Done", color: "GREEN" }] },
          { id: "F_prio", name: "Priority", dataType: "SINGLE_SELECT", options: [{ id: "O_p1", name: "P1", color: "RED" }, { id: "O_p2", name: "P2", color: "ORANGE" }, { id: "O_p3", name: "P3", color: "GRAY" }] },
          { id: "F_iter", name: "Iteration", dataType: "ITERATION", iterations: [{ id: "IT_7", title: "Iteration 7", startDate: date(-21), duration: 14, done: true }, { id: "IT_8", title: "Iteration 8", startDate: date(-7), duration: 14 }, { id: "IT_9", title: "Iteration 9", startDate: date(7), duration: 14 }] },
          { id: "F_est", name: "Estimate", dataType: "NUMBER" },
        ],
        items: [
          { id: "PVTI_52", content: { repo: "octo-org/app", number: 52 }, values: { Status: "In progress", Priority: "P1", Iteration: "Iteration 8", Estimate: 5 } },
          { id: "PVTI_62", content: { repo: "octo-org/app", number: 62 }, values: { Status: "Todo", Priority: "P2", Iteration: "Iteration 8" } },
          { id: "PVTI_64", content: { repo: "octo-org/app", number: 64 }, values: { Status: "In progress", Priority: "P2" } },
          { id: "PVTI_49", content: { repo: "octo-org/app", number: 49 }, values: { Priority: "P3" } },
          { id: "PVTI_61", content: { repo: "octo-org/app", number: 61 }, values: { Status: "Ready", Priority: "P1", Iteration: "Iteration 8" } },
          { id: "PVTI_44", content: { repo: "octo-org/app", number: 44 }, archived: true, values: { Status: "Done" } },
          { id: "PVTI_d1", draft: { id: "DI_d1", title: "Homebrew formula: one command installs every skill", body: "brew install … for every skill at once.", creator: "monalisa", assignees: [], createdAt: ago(3), updatedAt: ago(3) }, values: { Status: "Todo", Priority: "P3", Iteration: "Iteration 9" } },
        ],
      },
    },
  };
}
