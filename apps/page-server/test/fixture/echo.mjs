// A skill of the tests' own: the shared page server, and a page that says what it was asked.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PageServer, refuse } from "../../../../shared/page-server.mjs";

// TOME_ECHO_EMBED=1: its page can be embedded; TOME_ECHO_WORKS=1: it lists the works `<home>/works.json` holds.
export const shell = new PageServer({
  name: "tome-echo",
  kind: "echo",
  script: fileURLToPath(import.meta.url),
  home: () => process.env.TOME_ECHO_HOME,
  build: () => "b1",
  embed: process.env.TOME_ECHO_EMBED === "1",
  works: process.env.TOME_ECHO_WORKS === "1" ? () => JSON.parse(fs.readFileSync(path.join(process.env.TOME_ECHO_HOME, "works.json"), "utf8")) : undefined,
});

export async function handle(ctx, req) {
  const text = (status, s) => ({ status, type: "text/plain; charset=utf-8", body: Buffer.from(s) });
  const no = refuse(req, { write: "x-tome-echo" });
  if (no) return text(403, no);
  if (req.path === "/api/ping") return { status: 200, type: "application/json", body: Buffer.from(JSON.stringify({ ok: true, pid: process.pid, build: ctx.build, home: shell.home })) };
  // The queue: as `<home>/queue.json` says (none: nothing waits).
  if (req.path === "/api/queue") {
    let body = '{"docs":[]}';
    try {
      body = fs.readFileSync(path.join(shell.home, "queue.json"), "utf8");
    } catch {}
    return { status: 200, type: "application/json", body: Buffer.from(body) };
  }
  if (req.path === "/page") return { status: 200, type: "text/html; charset=utf-8", body: Buffer.from("<!doctype html><html><head><title>p</title></head><body></body></html>") };
  if (req.path === "/board") return { status: 200, type: "text/html; charset=utf-8", headers: { "Content-Security-Policy": "sandbox" }, body: Buffer.from("<html><head></head><body></body></html>") };
  return text(200, `${req.method} ${req.path} ${req.body.length}`);
}

if (process.argv[2] === "serve") shell.serve(Number(process.argv[process.argv.indexOf("--port") + 1]), { handle, csp: "default-src 'self'", maxBody: 1024 });
