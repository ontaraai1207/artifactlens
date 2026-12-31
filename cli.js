#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { preview } from "./lens.js";
import { dashboard, summary } from "./report.js";
const help = [
  "ArtifactLens 1.0.2 · Local GitHub Actions upload preview",
  "Usage: artifact-lens preview WORKFLOW [options]",
  "  --root DIR       Directory containing the build (default: current directory)",
  "  --step JOB:N     Only this upload (one-based index among all job steps)",
  "  --require PATH   Exact path inside each selected artifact (repeatable)",
  "  --json           Write the full report to stdout as JSON",
  "  --html FILE      Save an interactive offline report",
  "  --strict         Exit 1 on required misses or invalid upload, 2 if incomplete",
  "  --help           Show this message",
].join("\n");
async function main() {
  const { values: v, positionals: p } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: "string" },
      step: { type: "string" },
      require: { type: "string", multiple: true },
      json: { type: "boolean" },
      html: { type: "string" },
      strict: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (v.help) {
    console.log(help);
    return;
  }
  if (p.length !== 2 || p[0] !== "preview") throw Error(help);
  const input = await readFile(p[1], "utf8");
  const dest = v.html && resolve(v.html);
  if (v.root) process.chdir(v.root);
  const report = await preview(input, v);
  if (dest) await writeFile(dest, dashboard(report), { flag: "wx" });
  console.log(v.json ? JSON.stringify(report, null, 2) : summary(report));
  if (v.strict)
    process.exitCode = report.incomplete ? 2 : report.failed ? 1 : 0;
}
main().catch((e) => {
  console.error(
    "ArtifactLens: " +
      (e.code === "EEXIST"
        ? "Report exists. Choose a new --html path."
        : e.message.replace(/[\r\n]/g, " ")),
  );
  process.exitCode = 2;
});
