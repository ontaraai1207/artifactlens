import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { stringify } from "yaml";
import { JSDOM } from "jsdom";
import { dashboard } from "./report.js";
const cli = resolve("cli.js");
const run = (args, cwd = process.cwd()) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", cwd });
const dir = mkdtempSync(join(tmpdir(), "artifactlens-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
for (const [file, text] of Object.entries({
  "out/a.txt": "a",
  "out/b.txt": "bb",
  "out/assets/a.css": "xyz",
  "out/.hidden/check": "probe",
  "out/.env": "test",
  "lib/x.js": "x",
})) {
  mkdirSync(join(dir, file, ".."), { recursive: true });
  writeFileSync(join(dir, file), text);
}
function fixture(path, opts = {}, args = [], version = "v7") {
  const step = {
    uses: "actions/upload-artifact@" + version,
    with: { path, ...opts },
  };
  writeFileSync(
    join(dir, "w.yml"),
    stringify({ jobs: { linux: { steps: [{ run: "echo skipped" }, step] } } }),
  );
  const res = run(["preview", "w.yml", "--json", ...args], dir);
  assert.ok(res.stdout, res.stderr);
  const report = JSON.parse(res.stdout);
  return { ...report, code: res.status, u: report.uploads[0] };
}
test("sample report reproduces a missing dotfile", () => {
  const res = run([
    "preview",
    "example/release.yml",
    "--root",
    "example",
    "--require",
    ".well-known/probe.txt",
    "--json",
  ]);
  assert.equal(res.status, 0);
  assert.deepEqual(JSON.parse(res.stdout).counts, {
    Included: 2,
    Hidden: 1,
    Excluded: 1,
    Missing: 1,
  });
});
test("folder layout and size before compression", () => {
  const r = fixture("out/");
  assert.equal(r.bytes, 6);
  assert.equal(r.u.root, "out");
  assert.equal(r.counts.Hidden, 2);
  assert.deepEqual(
    r.u.rows.filter((x) => x.member).map((x) => x.member),
    ["a.txt", "assets/a.css", "b.txt"],
  );
});
test("single literal strips its parent", () =>
  assert.equal(fixture("out/a.txt").u.rows[0].member, "a.txt"));
test("recursive wildcard keeps folders", () =>
  assert.equal(fixture("out/**/*.css").u.rows[0].member, "assets/a.css"));
test("exclusions leave root unchanged", () => {
  const r = fixture("out/\n!out/**/*.css");
  assert.equal(r.counts.Excluded, 1);
  assert.equal(r.u.root, "out");
});
test("multiple unrelated roots", () =>
  assert.equal(fixture("out/*.txt\nlib/x.js").u.root, "."));
test("include hidden files and respect opt-out", () => {
  const r = fixture("out\n!out/.env", { "include-hidden-files": true }, [
    "--require",
    ".hidden/check",
    "--strict",
  ]);
  assert.equal(r.code, 0);
  assert.equal(r.counts.Excluded, 1);
  assert.equal(r.counts.Hidden, 0);
});
test("strict checks archive names and deduplicates requirements", () => {
  const r = fixture("out", {}, [
    "--require",
    "out/a.txt",
    "--require",
    "out/a.txt",
    "--strict",
  ]);
  assert.equal(r.code, 1);
  assert.equal(r.counts.Missing, 1);
  assert.match(
    r.u.rows.find((x) => x.status === "Missing").reason,
    /Stored as a.txt/,
  );
});
test("no files policy", () => {
  assert.equal(
    fixture("absent", { "if-no-files-found": "error" }, ["--strict"]).code,
    1,
  );
  assert.equal(
    fixture("absent", { "if-no-files-found": "ignore" }).u.warnings.length,
    0,
  );
});
test("archive false accepts one file only", () => {
  assert.equal(fixture("out", { archive: false }, ["--strict"]).code, 1);
  assert.equal(fixture("out/a.txt", { archive: false }, ["--strict"]).code, 0);
});
test("unsupported versions and expressions return incomplete", () => {
  for (const path of ["$" + "{{ matrix.dir }}", "../outside", "/tmp", "~/site"])
    assert.equal(fixture(path, {}, ["--strict"]).code, 2);
  assert.equal(fixture("out", {}, ["--strict"], "v4.3.0").code, 2);
  assert.equal(fixture("out", {}, ["--strict"], "v4").code, 0);
});
test("job index and conditional uploads", () => {
  writeFileSync(
    join(dir, "jobs.yml"),
    stringify({
      jobs: {
        a: {
          steps: [
            { uses: "actions/upload-artifact@v5", with: { path: "out" } },
          ],
        },
        b: {
          if: "false",
          steps: [
            { uses: "actions/upload-artifact@v6", with: { path: "lib" } },
          ],
        },
      },
    }),
  );
  const r = JSON.parse(
    run(["preview", "jobs.yml", "--json", "--step", "b:1"], dir).stdout,
  );
  assert.equal(r.uploads.length, 1);
  assert.equal(r.uploads[0].conditional, true);
  assert.equal(r.counts.Included, 1);
});
test("invalid YAML and missing steps", () => {
  for (const s of ["jobs: [", "jobs: {}"]) {
    writeFileSync(join(dir, "invalid.yml"), s);
    assert.equal(run(["preview", "invalid.yml"], dir).status, 2);
  }
});
test("report will not overwrite a file", () => {
  const original = readFileSync(join(dir, "out/a.txt"), "utf8");
  assert.equal(run(["preview", "w.yml", "--html", "out/a.txt"], dir).status, 2);
  assert.equal(readFileSync(join(dir, "out/a.txt"), "utf8"), original);
});
test("Archive only distinguishes an empty selection from a search miss", async () => {
  const { preview } = await import("./lens.js");
  const steps = [
    "example/site/",
    "example/site/.well-known/",
    "example/site/assets/\n!example/site/assets/**",
    "example/not-found/",
    "",
  ].map((path, i) => ({
    uses: "actions/upload-artifact@v7",
    with: { name: `upload-${i}`, path },
  }));
  const report = await preview(stringify({ jobs: { build: { steps } } }));
  const dom = new JSDOM(dashboard(report), { runScripts: "dangerously" });
  const d = dom.window.document;
  const [normal, hidden, excluded, missing, incomplete] = d.querySelectorAll(".empty");
  const input = d.querySelector("input");
  d.querySelector('[data-filter="Archive"]').click();
  assert.equal(normal.hidden, true);
  for (const empty of [hidden, excluded]) {
    assert.equal(empty.hidden, false);
    assert.match(empty.textContent, /Hidden.*Excluded/);
  }

  input.value = "not-in-this-report";
  input.dispatchEvent(new dom.window.Event("input"));
  assert.equal(normal.hidden, false);
  assert.match(normal.textContent, /search/);
  assert.match(hidden.textContent, /Hidden.*Excluded/);
  assert.match(excluded.textContent, /Hidden.*Excluded/);
  assert.equal(missing.textContent, "No matching files.");
  assert.match(incomplete.textContent, /Resolve the warning/);
  assert.equal(d.querySelector("output").textContent, "0 rows");

  d.querySelector('[data-filter="All"]').click();
  assert.match(hidden.textContent, /search/);
  input.value = "";
  input.dispatchEvent(new dom.window.Event("input"));
  assert.equal(hidden.hidden, true);
  dom.window.close();
});
test("Escape clears search without losing Archive only; Clear filters resets both", async () => {
  const { preview } = await import("./lens.js");
  const steps = [
    "example/site/",
    "example/site/.well-known/",
    "example/site/assets/\n!example/site/assets/**",
  ].map((path, i) => ({
    uses: "actions/upload-artifact@v7",
    with: { name: `upload-${i}`, path },
  }));
  const report = await preview(stringify({ jobs: { build: { steps } } }));
  const dom = new JSDOM(dashboard(report), { runScripts: "dangerously" });
  const d = dom.window.document;
  const input = d.querySelector("input");
  const archiveBtn = d.querySelector('[data-filter="Archive"]');
  const allBtn = d.querySelector('[data-filter="All"]');
  const resetBtn = d.querySelector("#reset");
  const output = d.querySelector("output");
  const allRows = [...d.querySelectorAll("tbody tr")];
  const archiveRows = allRows.filter((r) => r.dataset.status === "Included");
  assert.ok(archiveRows.length > 0 && archiveRows.length < allRows.length);
  const archiveLabel =
    archiveRows.length === 1 ? "1 row" : `${archiveRows.length} rows`;
  const allLabel = allRows.length === 1 ? "1 row" : `${allRows.length} rows`;

  archiveBtn.click();
  assert.equal(output.textContent, archiveLabel);
  input.value = "not-in-this-report";
  input.dispatchEvent(new dom.window.Event("input"));
  assert.equal(output.textContent, "0 rows");

  const composingEscape = new dom.window.KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    isComposing: true,
  });
  input.dispatchEvent(composingEscape);
  assert.equal(composingEscape.defaultPrevented, false);
  assert.equal(input.value, "not-in-this-report");
  assert.equal(archiveBtn.getAttribute("aria-pressed"), "true");
  assert.equal(allBtn.getAttribute("aria-pressed"), "false");
  assert.equal(output.textContent, "0 rows");
  assert.deepEqual(
    allRows.filter((r) => !r.hidden),
    [],
  );

  const escape = new dom.window.KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
  });
  input.dispatchEvent(escape);
  assert.equal(escape.defaultPrevented, true);
  assert.equal(input.value, "");
  assert.equal(archiveBtn.getAttribute("aria-pressed"), "true");
  assert.equal(allBtn.getAttribute("aria-pressed"), "false");
  assert.equal(output.textContent, archiveLabel);
  assert.deepEqual(
    allRows.filter((r) => !r.hidden),
    archiveRows,
  );

  resetBtn.click();
  assert.equal(allBtn.getAttribute("aria-pressed"), "true");
  assert.equal(archiveBtn.getAttribute("aria-pressed"), "false");
  assert.equal(resetBtn.disabled, true);
  assert.equal(output.textContent, allLabel);
  assert.equal(d.activeElement, input);
  dom.window.close();
});
test("offline dashboard filters, search, escaping and theme", () => {
  const r = fixture("out", { name: "<img src=x>" });
  const dom = new JSDOM(dashboard(r), { runScripts: "dangerously" });
  const d = dom.window.document;
  assert.equal(d.querySelector("img"), null);
  assert.equal(d.querySelector("h2").textContent, "<img src=x>");
  d.querySelector('[data-filter="Hidden"]').click();
  assert.equal(d.querySelector("output").textContent, "2 rows");
  const q = d.querySelector("input");
  q.value = "check";
  q.dispatchEvent(new dom.window.Event("input"));
  assert.equal(d.querySelector("output").textContent, "1 row");
  d.querySelector("#theme").click();
  assert.ok(d.body.classList.contains("light"));
  d.querySelector('[data-filter="Archive"]').click();
  assert.equal(d.querySelector("output").textContent, "0 rows");
  dom.window.close();
});
test(
  "links outside the workspace are not traversed",
  { skip: process.platform === "win32" },
  () => {
    symlinkSync(tmpdir(), join(dir, "external"), "dir");
    assert.equal(fixture("external/*", {}, ["--strict"]).code, 2);
  },
);

test("70 reference selections and search roots from upload-artifact v7", async () => {
  const { preview } = await import("./lens.js");
  const original = process.cwd();
  const cases = JSON.parse(readFileSync("reference-cases.json", "utf8"));
  assert.equal(cases.length, 70);
  try {
    process.chdir("example");
    for (const [path, hidden, root, expected] of cases) {
      const step = {
        uses: "actions/upload-artifact@v7",
        with: { path, "include-hidden-files": hidden },
      };
      const spec = stringify({ jobs: { build: { steps: [step] } } });
      const {
        uploads: [result],
      } = await preview(spec);
      assert.equal(result.root, root, path);
      assert.deepEqual(
        result.rows
          .filter((r) => r.status === "Included")
          .map((r) => r.source)
          .sort(),
        expected,
        path,
      );
    }
  } finally {
    process.chdir(original);
  }
});
test("two absent requirements remain two findings", () => {
  const r = fixture("out", {}, [
    "--require",
    "foo",
    "--require",
    "bar",
    "--strict",
  ]);
  assert.equal(r.code, 1);
  assert.equal(r.counts.Missing, 2);
});
test("later rules restore selected files", () => {
  const r = fixture("out/\n!out/assets\nout/assets/a.css");
  assert.ok(r.u.rows.some((x) => x.member === "assets/a.css"));
});
test('duplicate names and computed artifact names are visible',async()=>{
 const {preview}=await import('./lens.js')
 const steps=['same','same','$'+'{{ matrix.os }}'].map(name=>({uses:'actions/upload-artifact@v7',with:{name,path:'example/site/'}}))
 const {uploads}=await preview(stringify({jobs:{build:{steps}}}))
 assert.match(uploads[1].warnings.join(),/conflicting/)
 assert.match(uploads[2].warnings.join(),/dynamic/)
})
