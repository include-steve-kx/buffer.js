# Feature-scoped work

- For each change, select only the test files and, where practical, named cases
  that exercise the changed behavior or a directly affected dependency.
- Do not run unrelated tests. A shared import alone does not justify running
  every consumer's suite. Use a focused integration case for the affected path.
- Use `npm test -- tests/<feature>.test.js` for unit checks and
  `npm run test:browser -- tests/<feature>.browser.spec.js` for browser checks.
  Add `--grep "case name"` to narrow either command further.
- Browser checks default to Chrome. Add `--project webkit`, `--project firefox`
  or `--project all` only when the changed behavior needs those engines, such as
  SVG filtering, font metrics or browser-specific input. Keep the cases scoped.
- During iteration, use the existing development server. If production-bundle
  validation is relevant, use `npm run test:production -- <exact spec>` once for
  the final implementation. Do not rebuild unchanged code between checks.
- After a failure, rerun the failed case after fixing its cause. Broaden checks
  only when a new change or failure identifies another affected path.
- Stop after relevant checks pass. Documentation, commit-message and publication
  changes do not require rerunning application tests for unchanged code.
- Capture the affected UI state when needed. Do not automatically run full
  screenshot/theme/viewport matrices or benchmarks. Measure performance when
  requested or when a concrete performance concern calls for it.
- Full suites (`*:all` and the legacy `verify` alias) are explicit opt-in checks
  for a requested full regression, release, or a justified renderer-wide change.
  State why they are needed before running them.
- Do not weaken assertions, add retries, or skip relevant coverage to save time.
  Report exactly what was checked and any material validation limits.

See [focused testing commands](docs/testing.md). Keep changes to this workflow
small; improving turnaround is itself a scoped task.
