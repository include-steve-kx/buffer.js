# GitHub Pages

The public Computer is at <https://include-steve-kx.github.io/buffer.js/computer.html>. The graphics playground is at <https://include-steve-kx.github.io/buffer.js/>. Playroom is available from the desktop icon and Computer menu. There is no separate Playroom launch page: old Playroom links resolve to the normal Computer entry, preserving unrelated query parameters and fragments without launching an extra app.

New visitors get WebGL2 by default, with the existing HTML fallback if their browser cannot use WebGL2. Computer → About This Computer identifies the deployed revision and effective renderer. Sign in as admin with an empty password using Enter. This is the simulated computer's local login, not a server account.

`.github/workflows/deploy-pages.yml` builds and publishes pushes to `codex/webgl-renderer`. It does not merge into or publish `main` or the HTML branch. The workflow checks project-path redirects, runs `npm ci`, builds with `--base=/buffer.js/`, uploads only `dist`, and deploys through the `github-pages` environment. Action versions are pinned to verified commit hashes. Repository Settings → Pages uses GitHub Actions; the environment permits the WebGL branch.

The `/buffer.js/` base is required for project-site URLs. Font and cursor assets already use Vite's base; internal links and the Playroom alias preserve it as well. The JavaScript worker and its WASM module are emitted by Vite. See [Vite's Pages guide](https://vite.dev/guide/static-deploy.html#github-pages) and [GitHub's custom workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

For a local check, build once with `npm run build -- --base=/buffer.js/` and serve the output as the `/buffer.js/` directory of an ordinary static server. Then run:

```sh
npm test -- tests/session.test.js --grep 'old URLs|legacy aliases|development/preview aliases'
BUFFER_TEST_URL=http://127.0.0.1:5188/buffer.js/ npm run test:browser -- tests/pages.browser.spec.js
```

The same browser spec can target the public site with `BUFFER_TEST_URL=https://include-steve-kx.github.io/buffer.js/`. It checks actual WebGL presentation, fonts/cursors, QuickJS worker/WASM execution, production revision metadata, legacy redirects and navigation. Each run uses isolated browser storage.

Files and preferences are stored in the browser, not on GitHub. The hosted site has separate storage from localhost; use Export/Restore virtual disk to transfer files. Camera, clipboard, radio and audio retain their existing browser permission and remote-service requirements.
