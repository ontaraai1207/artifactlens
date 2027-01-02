# Help improve ArtifactLens

## Try it without writing code

[Open the sample](https://ontaraai1207.github.io/artifactlens/demo.html). Select Missing, then Archive only. Can you tell why the probe file is absent and where the stylesheet will land? [Tell me where you got stuck](https://github.com/ontaraai1207/artifactlens/issues/new?template=feedback.yml). A single sentence is useful. Please use fictional data.

## Your first pull request

1. [Share a sample result](https://github.com/ontaraai1207/artifactlens/issues/4) or compare a preview with a downloaded artifact. If the paths differ, reduce the case to a fictional file tree, the upload step and one expected archive path. [Check existing issues](https://github.com/ontaraai1207/artifactlens/issues) before coding.
2. Fork the repository and create a branch. Use Node 24 and run `npm ci` followed by `npm test`.
3. Make one focused change and add a regression test. Keep processing local. Run `npm run refresh-demo` to recreate both checked-in reports from the fictional site.
4. For UI changes, run `npx playwright install chromium` and `npm run browser`. Check keyboard navigation and narrow screens. Review screenshot changes before committing.
5. Open a PR with the issue number, the failing example and what you tested. Small documentation corrections are welcome too.

## Reporting problems

[Report a bug](https://github.com/ontaraai1207/artifactlens/issues/new?template=bug.yml) with the smallest example that shows it. Public issues and PRs should never contain real private data. Use GitHub private reporting if available for sensitive findings.
