# Focused testing

Run checks for the changed behavior and its directly affected dependencies.
Choose exact files, then narrow to named cases when the file covers more than
the change. The repository's [agent instructions](../AGENTS.md) apply this policy
to future work.

```sh
# Unit cases for a specific feature; other files are not scheduled.
npm test -- tests/display.test.js --grep bloom

# Iteration against the existing dev server, Chrome only.
npm run test:browser -- tests/bloom.browser.spec.js --grep "colored halo"

# Final production check when bundling matters; one build, exact cases.
npm run test:production -- tests/bloom.browser.spec.js --project all

# Inspect the selected commands without starting a build, server or tests.
npm run test:production -- tests/bloom.browser.spec.js --plan
```

`--grep` takes a regular expression. Browser commands accept `--project chrome`
(the default), `webkit`, `firefox`, or `all`. Use additional engines only for
behavior that warrants them. SVG display effects may warrant all three engines;
a pure JavaScript setting validator does not. Install Playwright engines only
when needed: `npx playwright install webkit firefox`.

Commands require existing, exact files under `tests/`; directories, wildcards,
missing files and unknown options fail before starting work. Multiple explicit
files are allowed. Production execution stops if the build fails, without retries.
For additional Playwright diagnostics, invoke its CLI with exact files and
projects rather than broadening the normal command.

After fixing a failure, rerun that case. Expand only if the fix affects another
path. Reuse passing results for unchanged code. Do not rerun application checks
after documentation or publication changes. Capture a relevant UI state when
needed; full visual matrices and benchmarks are not automatic feature steps.

## Full regression is opt-in

`npm run test:all` runs every unit file. `npm run test:browser:all` runs the full
development-server browser matrix. `npm run test:production:all` builds once and
runs that matrix on the isolated production preview. `npm run verify:all` combines
all unit tests with the production matrix; `verify` remains a legacy alias.
Use these for requested full validation, releases, or a justified broad renderer
change, with the reason stated before execution.

## Why this changed

The December 2, 2026 Bloom logs showed a 141-case browser run taking **6.3 minutes**,
followed by overlapping browser reruns. That run included complete login,
navigation and typography suites. Unit checks took approximately **one second**
and the logged Vite build took **129 ms**. The browser inventory had grown to
**534 cases across three engines**, running with one worker. Broad suite selection,
repeated checks and extra capture/benchmark work dominated this task's validation
time; these figures do not account for all implementation or research time.

The fix is to select less unrelated work, retain meaningful coverage for the
change, and stop once it passes. This tooling change itself was checked with only
its runner tests and test-selection inspection, without application tests or a
production build. Historical feature-validation documents keep their original
results; they are not instructions to repeat those matrices on every change.
