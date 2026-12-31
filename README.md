# ArtifactLens

**[Try a one-minute task](https://ontaraai1207.github.io/artifactlens/demo.html)** · [Share feedback](https://github.com/ontaraai1207/artifactlens/issues/new?template=feedback.yml) · [Contribute](https://github.com/ontaraai1207/artifactlens/blob/main/CONTRIBUTING.md)

Use **Archive only** and search for `theme.css`. Press Escape in the search field to see the whole archive. **Clear filters** restores all statuses and returns focus to search.

Select Missing, then Archive only. Can you tell why the probe file is absent and where the stylesheet will land?

[Open ArtifactLens](https://ontaraai1207.github.io/artifactlens/) · [Benchmarks](BENCHMARKS.md) · [Releases](https://github.com/ontaraai1207/artifactlens/releases)

![Desktop preview](docs/preview.jpg)

**See which files will ship before you upload a GitHub Actions artifact.**

I built ArtifactLens around a question I kept seeing in GitHub issues. If an upload succeeds, how do you know the next job got every file it needed? One developer [described a failed deployment](https://github.com/actions/upload-artifact/issues/614) after required files were left out. That's the situation the included example recreates.

ArtifactLens reads workflow YAML and walks a local build folder. It shows where files would land in the artifact, explains exclusions, and can stop CI when a specific file is missing. It never runs workflow commands or uploads files.

[Download the sample dashboard](https://github.com/ontaraai1207/artifactlens/raw/refs/heads/main/ArtifactLens.html) · [Example workflow](example/release.yml) · [Report a mismatch](https://github.com/ontaraai1207/artifactlens/issues)

## Try the example

Use Node.js 22.14 or newer and npm. Tested on Linux with Node 24.

~~~sh
git clone https://github.com/ontaraai1207/artifactlens.git
cd artifactlens
npm ci
npm run demo
~~~

Open the generated `demo.html` locally. Try the **Missing** filter, then **Archive only**. The example is deliberately incomplete. The website has four source files, two of which would ship.

| Workspace path | Predicted outcome |
| --- | --- |
| site/index.html | Included as index.html |
| site/assets/theme.css | Included as assets/theme.css |
| site/assets/debug.map | Excluded by the negative pattern |
| site/.well-known/probe.txt | Hidden and also required, so the requirement fails |

Review the staged files before enabling hidden files. A dedicated staging folder containing only intended files is often easier to check. Never include private configuration just to satisfy one requirement.

## Install the CLI from GitHub

Install the command in a project with Node 22.14+ and npm. This downloads the versioned package directly from GitHub Releases.

~~~sh
npm install --save-dev https://github.com/ontaraai1207/artifactlens/releases/download/v1.0.2/artifactlens-1.0.2.tgz
npx --no-install artifact-lens --help
~~~

[Contributor guide](CONTRIBUTING.md) · [Report a bug](https://github.com/ontaraai1207/artifactlens/issues/new?template=bug.yml)

## Check your build

Build your project first. From its root, run the CLI using the path to your ArtifactLens checkout. Optionally run `npm link` inside the checkout to use the `artifact-lens` command instead.

~~~sh
node /path/to/artifactlens/cli.js preview .github/workflows/release.yml
node /path/to/artifactlens/cli.js preview .github/workflows/release.yml --step build:2 --require index.html --require assets/theme.css --strict --html preview.html
~~~

| Option | Meaning |
| --- | --- |
| `--root DIR` | Workspace containing the built files. Defaults to your working directory. Workflow and report paths resolve before this change. |
| `--step JOB:N` | Pick an upload by job ID and one-based position among **all** its steps. |
| `--require PATH` | Require an exact, case-sensitive path inside each selected artifact. Repeat for multiple paths. |
| `--html FILE` | Write an interactive, offline report. Choose a fresh filename outside the upload folder. Existing files are protected. |
| `--json` | Write structured results to standard output. Sizes are bytes before compression. |
| `--strict` | Return 1 for unmet requirements, a configured no-files error or multiple files with archive disabled. Return 2 for an incomplete preview. |

Without strict mode, reports are informational. Input and command errors always return 2. A status of 0 does not verify the uploaded ZIP. Check the downloaded artifact separately when release correctness is critical.

### Empty uploads in strict mode

For an upload whose `path` is a nonexistent fictional folder such as `missing-site/`, the exit code depends on its `if-no-files-found` setting and any required archive paths:

| `if-no-files-found` | `--strict` | `--strict --require index.html` |
| --- | --- | --- |
| `ignore` | 0 (no warning) | 1 (required file missing) |
| `warn` | 0 (warning) | 1 (warning and missing file) |
| `error` | 1 (no files) | 1 (no files and missing file) |

A required path is checked independently of the workflow's empty-upload policy. A warning alone does not fail strict mode, but a missing required file does, even when the upload would ignore an empty selection.

## CI example

If the tool is checked out in `tools/artifactlens`, insert these steps after the build, before the upload. Use a trusted checkout with Node available.

~~~yaml
- run: npm ci --prefix tools/artifactlens --omit=dev
- run: node tools/artifactlens/cli.js preview .github/workflows/release.yml --require index.html --strict
~~~

With multiple uploads, add `--step` to target one. Adding steps changes their positions. The CLI itself uses no API keys, hosting or paid services. Dependency installation needs a network connection. Existing CI provider usage rules still apply.

## Scope and accuracy

- Models direct `actions/upload-artifact` steps with v4.4+ through v7 version tags, including the current v4 major tag. Supports workspace-relative files and directories, wildcards, ordered exclusions, dotfile settings, multiple search roots and the v7 archive toggle.
- Calculates the upload root from the literal search prefixes. A single literal file uses its parent directory. Multiple independent roots share their nearest common ancestor.
- Uses minimatch and a local directory walk. Ignores empty directories. Reports include candidate files and unmet requirements. A missing requirement can refer to an already listed excluded file. Sizes are counted per upload.
- Assumes each direct upload runs. Conditions, matrices, reusable workflows and shell steps are not evaluated. Dynamic names appear literally. Unsupported action refs and expressions in selection inputs produce incomplete results. No external paths or symlink traversal. Unusual escaping, platform-specific paths, symlink handling and different action versions may diverge from a runner.
- Use trusted files. The tool reads workflow text and filesystem metadata. Reports disclose filenames, upload patterns and names. Review them before sharing. Limits per step are 200 patterns, 2,048 characters per pattern and 100,000 visited entries.

## Verification and contributions

Run `npm test`. The suite includes CLI exit codes, dashboard interactions in jsdom and [70 reference cases](reference-cases.json). Each fixture records the input patterns, hidden-file setting, expected root and file list. Those expectations were generated locally using [upload-artifact v7's file selection function](https://github.com/actions/upload-artifact/blob/v7/src/shared/search.ts) with @actions/glob 0.7.0 against the example folder. No hosted jobs or uploads were needed.

If your actual artifact differs, please include a small synthetic file tree, the upload step, runner OS and expected member paths. Remove private paths and credentials.

MIT · [Monika](https://github.com/ontaraai1207)
