// A second page process, for the tests: sends the picks given (argv[2]: the
// project's id, argv[3]: [{id, rev}] as JSON) as the page's process does.
// Its env (TOME_PROJECT_HOME, FAKE_GH_WORLD, SLOW_OPS…) is the test's, so a
// test can stop it in the middle and see what is left.
import path from "node:path";
import { fileURLToPath } from "node:url";

const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/tome-project/scripts");
const { Projects } = await import(path.join(scripts, "store.mjs"));
const { startSend } = await import(path.join(scripts, "proposals.mjs"));
const entry = new Projects().get(process.argv[2]);
const r = startSend(entry, JSON.parse(process.argv[3]), { by: "page" });
console.log(JSON.stringify({ started: r.started, refused: r.refused }));
if (r.started.length) console.log(JSON.stringify(await r.run()));
