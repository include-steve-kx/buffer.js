# Contributing to buffer.js

The active application lives on `codex/webgl-renderer`. Open pull requests against that branch. The `main` branch carries the project introduction alongside the original renderer; it is not the current app checkout.

## Start locally

Fork the repository, then fetch the application branch from upstream. This also works when your fork initially contains only `main`. Use Node.js 24 and npm, matching CI.

```sh
git clone https://github.com/YOUR-USERNAME/buffer.js.git
cd buffer.js
git remote add upstream https://github.com/include-steve-kx/buffer.js.git
git fetch upstream codex/webgl-renderer
git switch -c my-change FETCH_HEAD
npm ci
npm run dev -- --port 5184
```

Open `http://127.0.0.1:5184/computer.html` or the graphics playground at `/`.

## Pick a change

- For a bug, describe the trigger and expected behavior. Include the browser, OS, effective renderer and full revision from Computer → About This Computer → Copy info. A short recording helps with interaction bugs.
- For a feature, open an issue describing what someone will do with it before starting a large implementation.
- For a sprite or experiment, include an original or appropriately licensed source, a small preview and any performance limits. Keep credits with imported artwork.

## Preserve the shared grid

Apps, menus, controls, windows and scene content compose into the same cell model. Keep `Buffer`, `Pixel`, `Shape` and authoring calls compatible. WebGL and HTML consume the same final cells.

Keep world zoom separate from character size. Use the shared layout and hit-testing transforms for pointers, scrollbars and window gestures. The independent cursor and invisible input/accessibility helpers retain their existing roles.

Preserve saved preferences, documents and asset licenses. Discuss new runtime dependencies and filesystem schema changes before a large implementation. Do not commit generated `dist/`, browser profiles, private files or unrelated media changes.

## Check the affected behavior

Select exact test files. Examples for an About-panel change:

```sh
npm test -- tests/system-info.test.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/about.browser.spec.js
```

Browser checks use installed Google Chrome by default. Add a scoped WebKit or Firefox check when the behavior depends on those engines. Use `--grep 'case name'` to narrow a file. Full suites are explicit opt-in checks; documentation changes do not need unrelated application tests.

For relevant production behavior, build/check once and reuse the bundle:

```sh
npm run test:production -- tests/about.browser.spec.js --grep 'opens About first|compact grids'
```

The delayed development-metadata case targets a development server. See the [testing policy](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/testing.md).

For visual changes, capture the affected state at normal and compact sizes with real content. Keep display effects, font and theme settings explicit. Performance claims need matched measurements; small UI changes do not require unrelated benchmarks.

## Send a pull request

Explain the concrete problem, resulting behavior and focused validation. Include a screenshot or recording for visual/interaction changes. Keep the diff small enough to review and identify remaining limits.

Push your feature branch with `git push -u origin my-change`, then select `codex/webgl-renderer` as the pull request's base branch on GitHub.

The Pages workflow publishes accepted pushes to `codex/webgl-renderer`; ordinary feature branches do not deploy. Default-branch introduction changes remain documentation/media changes unless a broader code migration has been agreed.
