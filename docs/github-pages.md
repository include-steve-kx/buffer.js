# Publishing the Computer

The public site is [ascii-computer.stevekx.com](https://ascii-computer.stevekx.com/). Its source lives on `main`. The root opens Computer with WebGL2 by default. The optional HTML backend remains available under View → Renderer and as an automatic fallback. CPU drawing APIs, app sessions and the virtual disk are shared between backends.

`/computer.html` remains a compatible Computer entry. Old `/playroom.html` bookmarks resolve to Computer, preserving unrelated query parameters and fragments. The in-desktop Playroom app remains available. Standalone `/playground`, `/playground.html`, `/classic` and `/classic.html` have been removed, including their entry points, old 3D dependencies and navigation. They return 404 instead of falling through to a second app.

## Custom domain: Cloudflare Workers Static Assets

`wrangler.jsonc` records the existing `ascii-computer` worker, custom domain and asset directory. It publishes `dist/` at the domain root with a real 404 page, without SPA fallback. No server-side application or secrets are bundled.

From a clean checkout of the accepted `main` revision, using Node.js 24 and a Cloudflare login authorized for this worker:

```sh
npm ci
npm run build
# Check this same output before publishing it:
npm exec playwright -- test --config=playwright.production.config.js --project=chrome tests/pages.browser.spec.js
npx wrangler@4.172.1 deploy --config wrangler.jsonc
```

This custom-domain publish is explicit; the repository does not contain a Cloudflare deployment credential. Changes pushed to `main` do not automatically publish to Cloudflare. The generated About panel records the exact source revision, branch and tracked dirty state. Publish clean output so it can be matched to GitHub.

## GitHub Pages mirror

`.github/workflows/deploy-pages.yml` builds and publishes accepted pushes to `main` at [the Pages mirror](https://include-steve-kx.github.io/buffer.js/). Feature branches do not deploy. The workflow checks redirects, runs `npm ci`, builds with `--base=/buffer.js/`, uploads only `dist/`, and deploys through the `github-pages` environment. Action versions are pinned. Repository Settings → Pages uses GitHub Actions; its deployment environment must permit `main`.

The mirror requires the `/buffer.js/` asset prefix. Fonts, cursor assets, workers, WASM and compatibility links use the configured base. The custom domain instead uses `/`.

## Verify the release

The focused production spec checks the root's actual WebGL presentation, font and cursor loads, QuickJS worker/WASM execution, revision metadata, saved sessions, legacy redirects and removal of old demos. It uses isolated browser storage:

```sh
BUFFER_TEST_URL=https://ascii-computer.stevekx.com/ npm run test:browser -- tests/pages.browser.spec.js
```

Sign in as admin with Enter; the default local account has no password. Computer → About This Computer identifies the effective renderer and revision. This login and all virtual files/preferences are local to the browser. Updating the site preserves storage on the same origin. Localhost, the custom domain and the Pages mirror have separate storage; Export/Restore virtual disk transfers files. Camera, clipboard, radio and audio retain their browser permissions and remote-service requirements.
