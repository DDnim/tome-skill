// Bundles src/extract.js and the packages it uses into the skill, with
// their licenses beside it. Run after changing a version: npm run build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../../skills/tome-feed/scripts/vendor");
fs.mkdirSync(out, { recursive: true });
const { metafile } = await build({
  entryPoints: [path.join(here, "src/extract.js")],
  outfile: path.join(out, "extract.mjs"),
  bundle: true,
  minify: true,
  platform: "node",
  format: "esm",
  target: "node20",
  legalComments: "none",
  metafile: true,
  external: ["canvas"],
  // Some of the packages are CommonJS and ask for Node's own modules.
  banner: { js: '// Built by apps/feed/build.mjs. Licenses: extract.LICENSES.md\nimport { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);' },
});
const names = new Set();
for (const f of Object.keys(metafile.inputs)) {
  const m = /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f);
  if (m) names.add(m[1]);
}
let text = "# Licenses of what extract.mjs holds\n";
for (const name of [...names].sort()) {
  const dir = path.join(here, "node_modules", name);
  const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  text += `\n## ${name} ${p.version} (${typeof p.license === "string" ? p.license : "see below"})\n\n${file ? "```\n" + fs.readFileSync(path.join(dir, file), "utf8").trim() + "\n```" : `${p.author?.name ?? p.author ?? ""}`}\n`;
}
fs.writeFileSync(path.join(out, "extract.LICENSES.md"), text);
console.log(`${[...names].length} packages, ${Math.round(fs.statSync(path.join(out, "extract.mjs")).size / 1024)} KB`);
